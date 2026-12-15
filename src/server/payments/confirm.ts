import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CURRENCY } from '@/config/payments';
import { ConflictError } from '@/lib/errors';
import { formatNaira } from '@/lib/money';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/database.types';
import { transitionOrder } from '@/server/orders/transition';
import type { OrderStatus } from '@/server/orders/state-machine';
import { raiseAlert } from '@/server/alerts/alerts';
import { applyTopUp, enqueueBooking } from '@/server/delivery/booking';
import type { VerifiedTransaction } from './paystack/types';

type Db = SupabaseClient<Database>;
export type VerifyVia = 'webhook' | 'verify' | 'reconcile';
export type ApplyOutcome = 'paid' | 'late_paid' | 'already_paid' | 'mismatch' | 'pending' | 'failed' | 'unknown_reference';

const STILL_PAYING: VerifiedTransaction['status'][] = ['ongoing', 'pending', 'processing', 'queued'];
const DUPLICATE_WINDOW_MS = 60 * 60_000;

/**
 * Apply a Paystack-verified transaction to its order. Idempotent and safe to call concurrently from
 * the webhook, verify-on-return and reconciliation (spec §10.2): the first caller wins, the rest
 * get 'already_paid'. Store hours are deliberately never consulted (FR-37).
 */
export async function applyVerification(tx: VerifiedTransaction, via: VerifyVia, db: Db = createAdminClient()): Promise<{ outcome: ApplyOutcome }> {
  const { data: pay } = await db
    .from('payments')
    .select('id, order_id, amount_kobo, kind, raw')
    .eq('reference', tx.reference)
    .maybeSingle();
  if (!pay) return { outcome: 'unknown_reference' };
  // Keep whatever else is stored on the payment (e.g. the dev fake's settings); record the latest answer.
  const raw = { ...((pay.raw as Record<string, unknown> | null) ?? {}), verify: tx.raw } as never;

  if (STILL_PAYING.includes(tx.status)) {
    await db.from('payments').update({ status: 'pending', raw }).eq('id', pay.id).neq('status', 'success');
    return { outcome: 'pending' };
  }
  if (tx.status !== 'success') {
    const status = tx.status === 'abandoned' ? 'abandoned' : 'failed';
    await db.from('payments').update({ status, raw }).eq('id', pay.id).neq('status', 'success');
    return { outcome: 'failed' };
  }

  if (tx.amountKobo !== Number(pay.amount_kobo) || tx.currency !== CURRENCY) {
    const note = `Paystack reported ${formatNaira(tx.amountKobo)} ${tx.currency}; expected ${formatNaira(Number(pay.amount_kobo))} (${pay.amount_kobo} kobo) ${CURRENCY}.`;
    await db.from('payments').update({ status: 'failed', raw }).eq('id', pay.id).neq('status', 'success');
    await db.from('orders').update({ attention: 'amount_mismatch', attention_note: note }).eq('id', pay.order_id).in('status', ['pending_payment', 'expired']);
    const { data: o } = await db.from('orders').select('public_ref').eq('id', pay.order_id).single();
    await raiseAlert('amount_mismatch', pay.order_id, { ref: o?.public_ref, detail: note });
    return { outcome: 'mismatch' };
  }

  // A delivery top-up (§11.4) never changes the order's status: it releases the held booking.
  if (pay.kind === 'top_up') {
    // Only the confirmation that flips the payment acts on it: webhook and verify can both arrive.
    if (await markPaymentSuccess(db, pay.id, tx, via, raw)) await applyTopUp(pay.order_id, pay.id);
    return { outcome: 'paid' };
  }

  // Up to two attempts: a version conflict from another writer means re-read and decide again.
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: order } = await db.from('orders').select('id, status, version, fulfillment').eq('id', pay.order_id).single();
    const status = order!.status as OrderStatus;
    if (status !== 'pending_payment' && status !== 'expired') {
      await markPaymentSuccess(db, pay.id, tx, via, raw);
      return { outcome: 'already_paid' };
    }
    try {
      await transitionOrder(db, {
        orderId: order!.id,
        from: status,
        to: 'paid',
        expectedVersion: order!.version,
        actor: `paystack:${via}`,
        fulfillment: order!.fulfillment,
        data: { reference: tx.reference, amount_kobo: tx.amountKobo, channel: tx.channel },
      });
    } catch (e) {
      if (e instanceof ConflictError) continue;
      throw e;
    }
    await markPaymentSuccess(db, pay.id, tx, via, raw);
    if (status === 'expired') {
      await db.from('orders').update({ attention: 'late_payment', attention_note: 'Paid after the order had expired. Cook it, or refund.' }).eq('id', order!.id);
      return { outcome: 'late_paid' };
    }
    await flagPossibleDuplicate(db, order!.id);
    // FR-18: book the rider as soon as payment is confirmed (§11 step 3).
    if (order!.fulfillment === 'delivery') await enqueueBooking(order!.id);
    return { outcome: 'paid' };
  }
  return { outcome: 'already_paid' };
}

/** Record the success; true only for the call that changed it. */
async function markPaymentSuccess(db: Db, paymentId: string, tx: VerifiedTransaction, via: VerifyVia, raw: never): Promise<boolean> {
  const { data } = await db
    .from('payments')
    .update({
      status: 'success',
      paid_at: tx.paidAt ?? new Date().toISOString(),
      channel: tx.channel,
      fee_kobo: tx.feesKobo,
      verified_via: via,
      raw,
    })
    .eq('id', paymentId)
    .neq('status', 'success')
    .select('id');
  return Boolean(data?.length);
}

/** E50: a second paid order for the same phone and identical cart within 60 minutes. */
async function flagPossibleDuplicate(db: Db, orderId: string) {
  const { data: me } = await db.from('orders').select('customer_phone, paid_at, order_items(menu_item_id, quantity)').eq('id', orderId).single();
  if (!me?.paid_at) return;
  const since = new Date(new Date(me.paid_at).getTime() - DUPLICATE_WINDOW_MS).toISOString();
  const { data: others } = await db
    .from('orders')
    .select('id, order_items(menu_item_id, quantity)')
    .eq('customer_phone', me.customer_phone)
    .neq('id', orderId)
    .not('status', 'in', '(pending_payment,expired,cancelled)')
    .gte('paid_at', since);
  const key = (items: { menu_item_id: string | null; quantity: number }[]) =>
    items.map((i) => `${i.menu_item_id}:${i.quantity}`).sort().join('|');
  const mine = key(me.order_items);
  if ((others ?? []).some((o) => key(o.order_items) === mine)) {
    await db
      .from('orders')
      .update({ attention: 'possible_duplicate', attention_note: 'Same phone and items as another paid order in the last hour. Check with the customer.' })
      .eq('id', orderId)
      .is('attention', null);
  }
}
