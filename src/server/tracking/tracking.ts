import 'server-only';
import { normalizeNigerianPhone } from '@/lib/phone';
import { computeTotals } from '@/lib/paystack-fee';
import type { NormalizedStatus } from '@/server/delivery/types';
import { reconcileTopUps } from '@/server/payments/reconcile';
import { verifyOrderPayment } from '@/server/payments/verify-order';
import { createAdminClient } from '@/lib/supabase/admin';
import type { OrderStatus } from '@/server/orders/state-machine';
import { rateLimit } from '@/server/security/rate-limit';
import { hashTrackingToken, newTrackingToken } from '@/server/security/tokens';
import { paymentState, type TrackingView } from './view-model';

/** Internal id for a tracking token (the original link or one issued by lookup), or null. */
export async function orderIdForToken(token: string): Promise<string | null> {
  const db = createAdminClient();
  const hash = hashTrackingToken(token);
  const { data } = await db.from('orders').select('id').eq('tracking_token_hash', hash).maybeSingle();
  if (data) return data.id;
  const { data: extra } = await db
    .from('order_access_tokens')
    .select('order_id')
    .eq('token_hash', hash)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();
  return extra?.order_id ?? null;
}

/**
 * Verify with Paystack on the customer's behalf (tracking page load, "Check payment",
 * "I've sent the money"). Limited per order, and skipped if checked in the last 10 seconds.
 */
export async function verifyForCustomer(token: string): Promise<void> {
  const orderId = await orderIdForToken(token);
  if (!orderId) return;
  const { data: pay } = await createAdminClient()
    .from('payments')
    .select('last_verified_at')
    .eq('order_id', orderId)
    .eq('kind', 'order')
    .maybeSingle();
  if (pay?.last_verified_at && Date.now() - new Date(pay.last_verified_at).getTime() < 10_000) return;
  const limit = await rateLimit(`verify:${orderId}`, 6, 60);
  if (!limit.ok) return;
  try {
    await verifyOrderPayment(orderId, 'verify');
    // A delivery top-up the customer just paid (review I6).
    await reconcileTopUps(new Date(), { orderIds: [orderId], minAgeMs: 0 });
  } catch (e) {
    console.error('[track] verify failed', e instanceof Error ? e.message : e);
  }
}

/** The tracking page's data, looked up by the token's hash (spec FR-34, E39). */
export async function getTrackingView(token: string): Promise<TrackingView | null> {
  const db = createAdminClient();
  const { data: o } = await db
    .from('orders')
    .select(
      'id, public_ref, status, fulfillment, created_at, paid_at, subtotal_kobo, delivery_fee_kobo, processing_fee_kobo, total_kobo, order_items(name_snapshot, quantity, line_total_kobo), payments(kind, status, authorization_url), order_events(to_status, created_at), deliveries(status, rider_name, rider_phone, tracking_url, quoted_fee_kobo, pending_fee_kobo, created_at)',
    )
    .eq('id', (await orderIdForToken(token)) ?? '00000000-0000-0000-0000-000000000000')
    .maybeSingle();
  if (!o) return null;
  const { data: s } = await db.from('store_settings').select('kitchen_phone').single();
  const pay = o.payments.find((p) => p.kind === 'order') ?? null;
  const state = paymentState(o.status, pay?.status ?? null);
  const d = o.fulfillment === 'delivery' ? ([...o.deliveries].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null) : null;
  const held = d && d.pending_fee_kobo !== null && !['failed', 'cancelled'].includes(d.status);
  return {
    ref: o.public_ref,
    status: o.status,
    paymentState: state,
    fulfillment: o.fulfillment,
    createdAt: o.created_at,
    paidAt: o.paid_at,
    items: o.order_items.map((i) => ({ name: i.name_snapshot, qty: i.quantity, lineTotalKobo: Number(i.line_total_kobo) })),
    breakdown: {
      subtotalKobo: Number(o.subtotal_kobo),
      deliveryFeeKobo: Number(o.delivery_fee_kobo),
      processingFeeKobo: Number(o.processing_fee_kobo),
      totalKobo: Number(o.total_kobo),
    },
    timeline: [...o.order_events]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((e) => ({ status: e.to_status as OrderStatus, at: e.created_at })),
    kitchenPhone: s?.kitchen_phone ?? '',
    authorizationUrl: state === 'awaiting' ? (pay?.authorization_url ?? null) : null,
    delivery: d
      ? { status: d.status as NormalizedStatus, rider: d.rider_name && d.rider_phone ? { name: d.rider_name, phone: d.rider_phone } : null, trackingUrl: d.tracking_url }
      : null,
    actionRequired: held
      ? {
          kind: o.deliveries.some((x) => x.status === 'failed') ? 'redelivery' : 'delivery_price_changed',
          fromKobo: Number(d.quoted_fee_kobo),
          toKobo: Number(d.pending_fee_kobo),
          topUpKobo: computeTotals(0, Number(d.pending_fee_kobo) - Number(d.quoted_fee_kobo)).totalKobo,
          refundKobo: Number(o.total_kobo) - Number(o.processing_fee_kobo),
          pickupAllowed: o.status !== 'out_for_delivery',
        }
      : null,
  };
}

/** Lookup links per order kept alive (each also expires after 7 days). */
const MAX_LOOKUP_LINKS = 3;

export type LookupResult = { found: true; token: string } | { found: false; rateLimited?: boolean };

/**
 * Recover a lost link with phone + order ref (spec FR-35, E37). Always a generic "not found".
 * Limited per IP, per phone number and per order ref, so guessing needs neither many IPs nor
 * many tries to be stopped. A found order gets an extra link; the original keeps working.
 */
export async function lookupOrder(input: { phone: string; ref: string }, ctx: { ip: string }): Promise<LookupResult> {
  const phone = normalizeNigerianPhone(input.phone);
  const ref = input.ref.trim().toUpperCase();
  const keys = [`lookup:ip:${ctx.ip}`, phone ? `lookup:phone:${phone}` : null, /^FK-[A-Z0-9]{4}$/.test(ref) ? `lookup:ref:${ref}` : null];
  for (const key of keys) {
    if (key && !(await rateLimit(key, 5, 600)).ok) return { found: false, rateLimited: true };
  }
  if (!phone || !/^FK-[A-Z0-9]{4}$/.test(ref)) return { found: false };
  const db = createAdminClient();
  const { data: o } = await db.from('orders').select('id').eq('public_ref', ref).eq('customer_phone', phone).maybeSingle();
  if (!o) return { found: false };
  return { found: true, token: await issueAccessToken(o.id) };
}

/** A fresh tracking link for an order (lookup, or the owner sending it by WhatsApp). The original keeps working. */
export async function issueAccessToken(orderId: string): Promise<string> {
  const db = createAdminClient();
  const o = { id: orderId };
  const { token, hash } = newTrackingToken();
  await db.from('order_access_tokens').insert({ token_hash: hash, order_id: o.id });
  // Keep only the newest few lookup links per order; older ones stop working.
  const { data: live } = await db
    .from('order_access_tokens')
    .select('token_hash')
    .eq('order_id', o.id)
    .order('created_at', { ascending: false });
  const stale = (live ?? []).slice(MAX_LOOKUP_LINKS).map((t) => t.token_hash);
  if (stale.length) await db.from('order_access_tokens').delete().in('token_hash', stale);
  return token;
}
