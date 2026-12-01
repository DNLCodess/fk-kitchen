import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { raiseAlert } from '@/server/alerts/alerts';
import { enqueueJob } from '@/server/jobs/queue';
import { getPaystackClient } from './paystack';
import type { PaystackClient } from './paystack/types';
import type { RefundFault } from './refund-amount';

export type RefundRequest = { orderId: string; amountKobo: number; fault: RefundFault; reason: string; ownerId: string };
export type RefundOutcome = { ok: true; refundId: string } | { ok: false; error: 'NOTHING_TO_REFUND' | 'EXCEEDS_PAID' | 'NOT_PAID' };

/**
 * Record a refund and queue it for Paystack (FR-15). The database trigger locks the payment, so
 * two quick taps can never refund more than was paid (the second gets EXCEEDS_PAID).
 */
/** Would this refund be accepted right now? (Checked before cancelling, so a cancel never strands a refund.) */
export async function checkRefund(orderId: string, amountKobo: number): Promise<{ ok: true; paymentId: string } | Extract<RefundOutcome, { ok: false }>> {
  if (!Number.isInteger(amountKobo) || amountKobo <= 0) return { ok: false, error: 'NOTHING_TO_REFUND' };
  const { data: pay } = await createAdminClient()
    .from('payments')
    .select('id, amount_kobo, status, refunds(amount_kobo, status)')
    .eq('order_id', orderId)
    .eq('kind', 'order')
    .maybeSingle();
  if (!pay || pay.status !== 'success') return { ok: false, error: 'NOT_PAID' };
  const refunded = pay.refunds.filter((r) => r.status !== 'failed').reduce((s, r) => s + Number(r.amount_kobo), 0);
  if (amountKobo > Number(pay.amount_kobo) - refunded) return { ok: false, error: 'EXCEEDS_PAID' };
  return { ok: true, paymentId: pay.id };
}

export async function requestRefund(input: RefundRequest): Promise<RefundOutcome> {
  const check = await checkRefund(input.orderId, input.amountKobo);
  if (!check.ok) return check;
  const db = createAdminClient();
  const pay = { id: check.paymentId };

  const { data: refund, error } = await db
    .from('refunds')
    .insert({ payment_id: pay.id, amount_kobo: input.amountKobo, fault: input.fault, reason: input.reason, requested_by: null })
    .select('id')
    .single();
  if (error) {
    if (error.message.includes('REFUND_EXCEEDS_PAYMENT')) return { ok: false, error: 'EXCEEDS_PAID' };
    throw new Error(`Could not record the refund: ${error.message}`);
  }
  const { data: order } = await db.from('orders').select('status').eq('id', input.orderId).single();
  await db.from('order_events').insert({
    order_id: input.orderId,
    from_status: order!.status,
    to_status: order!.status,
    actor: `owner:${input.ownerId}`,
    reason: input.reason,
    data: { refund_requested_kobo: input.amountKobo, fault: input.fault },
  });
  await enqueueJob('process_refund', { refundId: refund.id }, { dedupeKey: `refund:${refund.id}` });
  return { ok: true, refundId: refund.id };
}

/** Job handler: send a pending refund to Paystack; a failure flags the order for the owner. */
export async function processRefund(payload: Record<string, unknown>, paystack: PaystackClient = getPaystackClient()): Promise<void> {
  const db = createAdminClient();
  const { data: refund } = await db
    .from('refunds')
    .select('id, amount_kobo, reason, status, provider_ref, payments(reference, order_id)')
    .eq('id', String(payload.refundId))
    .single();
  if (!refund || refund.status !== 'pending' || refund.provider_ref) return; // already sent
  const pay = refund.payments as unknown as { reference: string; order_id: string };
  const result = await paystack.refund(pay.reference, Number(refund.amount_kobo), refund.reason);
  await db.from('refunds').update({ provider_ref: result.providerRef, status: result.status }).eq('id', refund.id);
  if (result.status === 'failed') {
    await db
      .from('orders')
      .update({ attention: 'refund_failed', attention_note: 'Paystack could not process the refund. Retry it from the order.' })
      .eq('id', pay.order_id);
    await raiseAlert('refund_failed', refund.id, { detail: `Paystack could not refund ₦${Number(refund.amount_kobo) / 100}. Retry it from the order.` });
  }
}
