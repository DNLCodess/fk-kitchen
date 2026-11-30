import 'server-only';
import { normalizeNigerianPhone } from '@/lib/phone';
import { createAdminClient } from '@/lib/supabase/admin';
import type { OrderStatus } from '@/server/orders/state-machine';
import { rateLimit } from '@/server/security/rate-limit';
import { hashTrackingToken, newTrackingToken } from '@/server/security/tokens';
import { paymentState, type TrackingView } from './view-model';

/** Internal id for a tracking token, or null. */
export async function orderIdForToken(token: string): Promise<string | null> {
  const { data } = await createAdminClient().from('orders').select('id').eq('tracking_token_hash', hashTrackingToken(token)).maybeSingle();
  return data?.id ?? null;
}

/** The tracking page's data, looked up by the token's hash (spec FR-34, E39). */
export async function getTrackingView(token: string): Promise<TrackingView | null> {
  const db = createAdminClient();
  const { data: o } = await db
    .from('orders')
    .select(
      'id, public_ref, status, fulfillment, created_at, paid_at, subtotal_kobo, delivery_fee_kobo, processing_fee_kobo, total_kobo, order_items(name_snapshot, quantity, line_total_kobo), payments(kind, status, authorization_url), order_events(to_status, created_at)',
    )
    .eq('tracking_token_hash', hashTrackingToken(token))
    .maybeSingle();
  if (!o) return null;
  const { data: s } = await db.from('store_settings').select('kitchen_phone').single();
  const pay = o.payments.find((p) => p.kind === 'order') ?? null;
  const state = paymentState(o.status, pay?.status ?? null);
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
  };
}

export type LookupResult = { found: true; token: string } | { found: false; rateLimited?: boolean };

/**
 * Recover a lost link with phone + order ref (spec FR-35, E37). Always a generic "not found".
 * On success a new token is issued; the old (lost) link stops working.
 */
export async function lookupOrder(input: { phone: string; ref: string }, ctx: { ip: string }): Promise<LookupResult> {
  const limit = await rateLimit(`lookup:${ctx.ip}`, 5, 600);
  if (!limit.ok) return { found: false, rateLimited: true };
  const phone = normalizeNigerianPhone(input.phone);
  const ref = input.ref.trim().toUpperCase();
  if (!phone || !/^FK-[A-Z0-9]{4}$/.test(ref)) return { found: false };
  const db = createAdminClient();
  const { data: o } = await db.from('orders').select('id').eq('public_ref', ref).eq('customer_phone', phone).maybeSingle();
  if (!o) return { found: false };
  const { token, hash } = newTrackingToken();
  await db.from('orders').update({ tracking_token_hash: hash }).eq('id', o.id);
  return { found: true, token };
}
