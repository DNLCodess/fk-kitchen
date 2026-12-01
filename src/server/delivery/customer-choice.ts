import 'server-only';
import { createHash } from 'node:crypto';
import { serverEnv } from '@/lib/env';
import { computeTotals } from '@/lib/paystack-fee';
import { createAdminClient } from '@/lib/supabase/admin';
import { cancelOrder } from '@/server/admin/orders';
import type { StoreSettings } from '@/server/catalog/types';
import { receiptEmail } from '@/server/checkout/receipt-email';
import { getPaystackClient } from '@/server/payments/paystack';
import { PaystackRejectedError, PaystackUnavailableError, type PaystackClient } from '@/server/payments/paystack/types';
import { refundTopUps, requestRefund } from '@/server/payments/refunds';
import { cancelBookedDelivery } from './booking';
import type { DeliveryProvider } from './types';
import { rateLimit } from '@/server/security/rate-limit';
import { orderIdForToken } from '@/server/tracking/tracking';
import type { OrderStatus } from '@/server/orders/state-machine';

type Hold = {
  order: { id: string; public_ref: string; status: OrderStatus; version: number; customer_email: string | null; delivery_fee_kobo: number; total_kobo: number; processing_fee_kobo: number };
  delivery: { id: string; quoted_fee_kobo: number; pending_fee_kobo: number };
  /** A second delivery after a failed drop-off (customer-caused, E26): pickup refunds nothing. */
  redelivery: boolean;
};
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** The price-change hold the customer is being asked about (§11.4), or null. */
async function currentHold(token: string): Promise<Hold | null> {
  const orderId = await orderIdForToken(token);
  if (!orderId) return null;
  const db = createAdminClient();
  const { data: order } = await db
    .from('orders')
    .select('id, public_ref, status, version, customer_email, delivery_fee_kobo, total_kobo, processing_fee_kobo, fulfillment')
    .eq('id', orderId)
    .single();
  if (!order || order.fulfillment !== 'delivery' || !['paid', 'preparing', 'ready', 'out_for_delivery'].includes(order.status)) return null;
  const { data: d } = await db
    .from('deliveries')
    .select('id, quoted_fee_kobo, pending_fee_kobo')
    .eq('order_id', orderId)
    .not('status', 'in', '(failed,cancelled)')
    .not('pending_fee_kobo', 'is', null)
    .maybeSingle();
  if (!d) return null;
  const { count: failed } = await db.from('deliveries').select('*', { count: 'exact', head: true }).eq('order_id', orderId).eq('status', 'failed');
  return { order, delivery: { id: d.id, quoted_fee_kobo: Number(d.quoted_fee_kobo), pending_fee_kobo: Number(d.pending_fee_kobo) }, redelivery: Boolean(failed) };
}

/** What the customer pays to keep delivery: the difference, grossed up for Paystack like any charge (D6). */
export const topUpAmount = (fromKobo: number, toKobo: number) => computeTotals(0, toKobo - fromKobo).totalKobo;

/**
 * Pay the delivery price difference (FR-16, spec §9.1 top-up). One payment per hold: its reference
 * comes from the hold, so a double tap reuses it.
 */
export async function startTopUp(
  token: string,
  ctx: { ip: string; paystack?: PaystackClient; settings?: StoreSettings },
): Promise<{ ok: true; authorizationUrl: string } | { ok: false; error: 'NO_ACTION_REQUIRED' | 'PAYMENT_PROVIDER_DOWN' | 'RATE_LIMITED' }> {
  const hold = await currentHold(token);
  if (!hold) return { ok: false, error: 'NO_ACTION_REQUIRED' };
  if (!(await rateLimit(`topup:${hold.order.id}`, 10, 60)).ok) return { ok: false, error: 'RATE_LIMITED' };
  const db = createAdminClient();
  const amount = topUpAmount(hold.delivery.quoted_fee_kobo, hold.delivery.pending_fee_kobo);
  const digest = createHash('sha256').update(`${hold.delivery.id}:${hold.delivery.pending_fee_kobo}`).digest();
  const reference = `${hold.order.public_ref}-T${Array.from(digest.subarray(0, 6), (b) => ALPHABET[b % ALPHABET.length]).join('')}`;

  const { data: created, error } = await db
    .from('payments')
    .insert({
      order_id: hold.order.id,
      kind: 'top_up',
      reference,
      amount_kobo: amount,
      status: 'initialized',
      init_started_at: new Date().toISOString(),
      // Binds the payment to the exact hold it prices: it can never release a different one.
      raw: { top_up: { delivery_id: hold.delivery.id, pending_fee_kobo: hold.delivery.pending_fee_kobo } } as never,
    })
    .select('id')
    .maybeSingle();
  if (error && error.code !== '23505') throw new Error(`Could not start the top-up: ${error.message}`);
  if (!created) {
    // Another tap is opening Paystack for this hold: wait briefly for its link.
    for (let i = 0; i < 10; i++) {
      const { data: p } = await db.from('payments').select('authorization_url').eq('reference', reference).maybeSingle();
      if (!p) break; // that attempt failed and was withdrawn
      if (p.authorization_url) return { ok: true, authorizationUrl: p.authorization_url };
      await new Promise((r) => setTimeout(r, 500));
    }
    return { ok: false, error: 'PAYMENT_PROVIDER_DOWN' };
  }
  try {
    const session = await (ctx.paystack ?? getPaystackClient()).initialize({
      reference,
      amountKobo: amount,
      email: receiptEmail(hold.order.customer_email, hold.order.public_ref, serverEnv().receiptFallbackEmail),
      callbackUrl: `${serverEnv().siteUrl}/track/${token}`,
      metadata: { order_ref: hold.order.public_ref, kind: 'delivery_top_up' },
    });
    await db.from('payments').update({ authorization_url: session.authorizationUrl, access_code: session.accessCode }).eq('id', created.id);
    return { ok: true, authorizationUrl: session.authorizationUrl };
  } catch (e) {
    if (e instanceof PaystackUnavailableError || e instanceof PaystackRejectedError) {
      // Nothing reached Paystack's checkout: withdraw it so the next tap starts cleanly.
      await db.from('payments').delete().eq('id', created.id).eq('status', 'initialized');
      return { ok: false, error: 'PAYMENT_PROVIDER_DOWN' };
    }
    throw e;
  }
}

/**
 * The other two answers to a delivery price change (spec §9.1 delivery-choice, §11.4):
 * - `pickup`: the delivery fee is refunded (the company's price change, so not the customer's fault);
 * - `refund`: the order is cancelled and refunded minus Paystack's fee (customer's choice, FR-15).
 */
export async function chooseDeliveryOutcome(
  token: string,
  choice: 'pickup' | 'refund',
  deps: { settings?: StoreSettings; providerFor?: (id: string) => DeliveryProvider | null } = {},
): Promise<{ ok: true } | { ok: false; error: 'INVALID_STATE' }> {
  const hold = await currentHold(token);
  if (!hold) return { ok: false, error: 'INVALID_STATE' };
  const db = createAdminClient();
  const { order } = hold;
  // Once the food has left with a rider (re-delivery after a failed drop-off), pickup is no longer
  // a way out: the order can't go back to the counter (review I7).
  if (choice === 'pickup' && order.status === 'out_for_delivery') return { ok: false, error: 'INVALID_STATE' };

  if (choice === 'pickup') {
    // Releases the hold once; any booking the company already made is cancelled with it (review I2).
    const released = await cancelBookedDelivery(order.id, deps);
    if (!released.claimed) return { ok: false, error: 'INVALID_STATE' };
    await db.from('orders').update({ fulfillment: 'pickup' }).eq('id', order.id);
    await db.from('orders').update({ attention: null, attention_note: null }).eq('id', order.id).eq('attention', 'delivery_price_changed');
    await db.from('order_events').insert({ order_id: order.id, from_status: order.status, to_status: order.status, actor: 'customer', data: { delivery_choice: 'pickup' } });
    if (!hold.redelivery && Number(order.delivery_fee_kobo) > 0) {
      const r = await requestRefund({
        orderId: order.id,
        amountKobo: Number(order.delivery_fee_kobo),
        fault: 'provider',
        reason: 'Switched to pickup after the delivery price changed',
        ownerId: 'customer',
        actor: 'customer',
      });
      if (!r.ok) await db.from('orders').update({ attention: 'refund_failed', attention_note: 'The customer switched to pickup; refund their delivery fee from the order.' }).eq('id', order.id);
      await refundTopUps(order.id, { reason: 'Switched to pickup after the delivery price changed', ownerId: 'customer', actor: 'customer' });
    }
    return { ok: true };
  }

  const r = await cancelOrder({
    orderId: order.id,
    expectedVersion: order.version,
    fault: 'customer',
    amountKobo: Number(order.total_kobo) - Number(order.processing_fee_kobo),
    reason: 'Customer cancelled after the delivery price changed',
    ownerId: 'customer',
    actor: 'customer',
  }, deps);
  if (!r.ok) return { ok: false, error: 'INVALID_STATE' };
  await db.from('orders').update({ attention: null, attention_note: null }).eq('id', order.id).eq('attention', 'delivery_price_changed');
  return { ok: true };
}
