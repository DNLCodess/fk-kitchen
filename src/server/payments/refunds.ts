import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { raiseAlert } from '@/server/alerts/alerts';
import { enqueueJob } from '@/server/jobs/queue';
import { getPaystackClient } from './paystack';
import { PaystackRejectedError, type PaystackClient } from './paystack/types';
import type { RefundFault } from './refund-amount';

export type RefundRequest = {
  orderId: string;
  amountKobo: number;
  fault: RefundFault;
  reason: string;
  ownerId: string;
  /** Event actor; defaults to owner:<ownerId>. */
  actor?: string;
  /** Refund this payment (e.g. a delivery top-up); defaults to the order's own payment. */
  paymentId?: string;
};
export type RefundOutcome = { ok: true; refundId: string } | { ok: false; error: 'NOTHING_TO_REFUND' | 'EXCEEDS_PAID' | 'NOT_PAID' };

/**
 * Record a refund and queue it for Paystack (FR-15). The database trigger locks the payment, so
 * two quick taps can never refund more than was paid (the second gets EXCEEDS_PAID).
 */
/** Would this refund be accepted right now? (Checked before cancelling, so a cancel never strands a refund.) */
export async function checkRefund(orderId: string, amountKobo: number, paymentId?: string): Promise<{ ok: true; paymentId: string } | Extract<RefundOutcome, { ok: false }>> {
  if (!Number.isInteger(amountKobo) || amountKobo <= 0) return { ok: false, error: 'NOTHING_TO_REFUND' };
  const q = createAdminClient().from('payments').select('id, amount_kobo, status, refunds(amount_kobo, status)').eq('order_id', orderId);
  const { data: pay } = await (paymentId ? q.eq('id', paymentId) : q.eq('kind', 'order')).maybeSingle();
  if (!pay || pay.status !== 'success') return { ok: false, error: 'NOT_PAID' };
  const refunded = pay.refunds.filter((r) => r.status !== 'failed').reduce((s, r) => s + Number(r.amount_kobo), 0);
  if (amountKobo > Number(pay.amount_kobo) - refunded) return { ok: false, error: 'EXCEEDS_PAID' };
  return { ok: true, paymentId: pay.id };
}

export async function requestRefund(input: RefundRequest): Promise<RefundOutcome> {
  const check = await checkRefund(input.orderId, input.amountKobo, input.paymentId);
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
    actor: input.actor ?? `owner:${input.ownerId}`,
    reason: input.reason,
    data: { refund_requested_kobo: input.amountKobo, fault: input.fault },
  });
  await enqueueJob('process_refund', { refundId: refund.id }, { dedupeKey: `refund:${refund.id}` });
  return { ok: true, refundId: refund.id };
}

/**
 * Refund every delivery top-up on an order in full (review I5): a top-up only ever paid for a
 * delivery, so cancelling the order or switching to pickup gives it back.
 */
export async function refundTopUps(orderId: string, input: { reason: string; ownerId: string; actor?: string }): Promise<void> {
  const { data: pays } = await createAdminClient()
    .from('payments')
    .select('id, amount_kobo, refunds(amount_kobo, status)')
    .eq('order_id', orderId)
    .eq('kind', 'top_up')
    .eq('status', 'success');
  for (const p of pays ?? []) {
    const refunded = p.refunds.filter((r) => r.status !== 'failed').reduce((s, r) => s + Number(r.amount_kobo), 0);
    const left = Number(p.amount_kobo) - refunded;
    if (left > 0) await requestRefund({ orderId, paymentId: p.id, amountKobo: left, fault: 'provider', ...input });
  }
}

/** Job handler: send a pending refund to Paystack exactly once; a failure flags the order. */
export async function processRefund(payload: Record<string, unknown>, paystack: PaystackClient = getPaystackClient()): Promise<void> {
  const db = createAdminClient();
  const { data: refund } = await db
    .from('refunds')
    .select('id, amount_kobo, reason, status, provider_ref, payments(reference, order_id)')
    .eq('id', String(payload.refundId))
    .single();
  if (!refund || refund.status !== 'pending') return;
  const pay = refund.payments as unknown as { reference: string; order_id: string };

  if (refund.provider_ref?.startsWith('sending:')) {
    // An earlier attempt may have reached Paystack before timing out: never post it again.
    await fail(refund.id, pay.order_id, Number(refund.amount_kobo), 'The refund may or may not have gone through. Check the Paystack dashboard before refunding again.');
    return;
  }
  if (refund.provider_ref) return; // already accepted by Paystack

  // Claim the send (compare-and-set), so two runners can't both post it.
  const { data: claimed } = await db
    .from('refunds')
    .update({ provider_ref: `sending:${new Date().toISOString()}` })
    .eq('id', refund.id)
    .is('provider_ref', null)
    .select('id');
  if (!claimed?.length) return;

  let result;
  try {
    result = await paystack.refund(pay.reference, Number(refund.amount_kobo), refund.reason);
  } catch (e) {
    if (e instanceof PaystackRejectedError) {
      await fail(refund.id, pay.order_id, Number(refund.amount_kobo), `Paystack refused the refund: ${e.message}. Try again from the order or contact Paystack.`);
      return;
    }
    throw e; // timeout/outage: the job retries, and the retry flags it instead of re-posting
  }
  await db.from('refunds').update({ provider_ref: result.providerRef, status: result.status }).eq('id', refund.id);
  if (result.status === 'failed') {
    await fail(refund.id, pay.order_id, Number(refund.amount_kobo), 'Paystack could not process the refund. Retry it from the order.', false);
  }
}

async function fail(refundId: string, orderId: string, amountKobo: number, note: string, markRefund = true) {
  const db = createAdminClient();
  if (markRefund) await db.from('refunds').update({ status: 'failed' }).eq('id', refundId);
  await db.from('orders').update({ attention: 'refund_failed', attention_note: note }).eq('id', orderId);
  await raiseAlert('refund_failed', refundId, { detail: `Refund of ₦${amountKobo / 100}: ${note}` });
}
