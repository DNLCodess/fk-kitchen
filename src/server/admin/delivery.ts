import 'server-only';
import { serverEnv } from '@/lib/env';
import { formatNaira } from '@/lib/money';
import { whatsappLink } from '@/lib/phone';
import { createAdminClient } from '@/lib/supabase/admin';
import { getStoreSettingsFresh } from '@/server/catalog/fresh';
import type { StoreSettings } from '@/server/catalog/types';
import { agreedFee, cancelBookedDelivery, nextExternalRef } from '@/server/delivery/booking';
import { priceDropoff } from '@/server/delivery/quote';
import { getDeliveryProvider, kitchenPoint, providerById } from '@/server/delivery/registry';
import { STATUS_RANK, type DeliveryProvider } from '@/server/delivery/types';
import { refundTopUps, requestRefund } from '@/server/payments/refunds';
import { issueAccessToken } from '@/server/tracking/tracking';

type Deps = { settings?: StoreSettings; provider?: DeliveryProvider | null; providerFor?: (id: string) => DeliveryProvider | null };
const ORDER = 'id, public_ref, status, fulfillment, env, attention, delivery_fee_kobo, delivery_address, delivery_lat, delivery_lng, customer_name, customer_phone';

async function ownOrder(orderId: string) {
  const { data } = await createAdminClient().from('orders').select(ORDER).eq('id', orderId).maybeSingle();
  return data && data.env === serverEnv().appEnv ? data : null;
}

/**
 * Owner converts a delivery order to pickup (E23, FR-20): any rider is cancelled and the delivery
 * fee is refunded (the delivery problem isn't the customer's fault).
 */
export async function ownerSwitchToPickup(orderId: string, ownerId: string, deps: Deps = {}): Promise<{ ok: boolean }> {
  const o = await ownOrder(orderId);
  if (!o || o.fulfillment !== 'delivery' || !['paid', 'preparing', 'ready'].includes(o.status)) return { ok: false };
  const db = createAdminClient();
  // Clear the old flag first: if the company cancel then fails, its flag must survive (review I8).
  await db.from('orders').update({ fulfillment: 'pickup', attention: null, attention_note: null }).eq('id', orderId);
  await db.from('order_events').insert({ order_id: orderId, from_status: o.status, to_status: o.status, actor: `owner:${ownerId}`, data: { switched_to_pickup: true, attention_resolved: o.attention } });
  await cancelBookedDelivery(orderId, deps);
  if (Number(o.delivery_fee_kobo) > 0) {
    const r = await requestRefund({ orderId, amountKobo: Number(o.delivery_fee_kobo), fault: 'provider', reason: 'Switched to pickup: delivery unavailable', ownerId });
    if (!r.ok) await db.from('orders').update({ attention: 'refund_failed', attention_note: 'Switched to pickup; refund the delivery fee from the order.' }).eq('id', orderId);
  }
  await refundTopUps(orderId, { reason: 'Switched to pickup: delivery unavailable', ownerId });
  return { ok: true };
}

/**
 * A fresh tracking link in a WhatsApp message, so the customer can make their delivery choice
 * (§11.4: "the owner gets a one-tap WhatsApp message with the tracking link").
 */
export async function sendDeliveryLink(orderId: string): Promise<{ ok: true; whatsappUrl: string } | { ok: false }> {
  const o = await ownOrder(orderId);
  if (!o) return { ok: false };
  const url = `${serverEnv().siteUrl}/track/${await issueAccessToken(orderId)}`;
  const ask =
    o.attention === 'delivery_price_changed'
      ? 'The delivery price changed. Please choose how you would like to continue here:'
      : 'You can follow your order here:';
  return { ok: true, whatsappUrl: whatsappLink(o.customer_phone, `Hello ${o.customer_name}, this is FK Kitchen about order ${o.public_ref}. ${ask} ${url}`) };
}

/**
 * Re-deliver after a failed drop-off (E26): a new quote for the same pin, held until the customer
 * pays the new delivery fee (customer-caused, so the kitchen doesn't pay).
 */
export async function redeliver(orderId: string, ownerId: string, deps: Deps = {}): Promise<{ ok: true } | { ok: false; error?: 'DELIVERY_UNAVAILABLE' }> {
  const o = await ownOrder(orderId);
  if (!o || o.fulfillment !== 'delivery' || !['ready', 'out_for_delivery'].includes(o.status) || o.attention !== 'delivery_failed') return { ok: false };
  const db = createAdminClient();
  const { data: last } = await db.from('deliveries').select('provider, status').eq('order_id', orderId).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!last || last.status !== 'failed') return { ok: false };
  const settings = deps.settings ?? (await getStoreSettingsFresh());
  const kitchen = kitchenPoint(settings);
  const provider = deps.provider !== undefined ? deps.provider : (providerById(last.provider, settings) ?? getDeliveryProvider(settings));
  if (!kitchen || !provider || o.delivery_lat === null || o.delivery_lng === null) return { ok: false, error: 'DELIVERY_UNAVAILABLE' };
  const q = await priceDropoff(provider, kitchen, { address: o.delivery_address ?? '', lat: o.delivery_lat, lng: o.delivery_lng });
  if (!q.ok) return { ok: false, error: 'DELIVERY_UNAVAILABLE' };
  // What the customer has agreed so far, top-ups included (review I4).
  const paid = await agreedFee(o);
  await db.from('deliveries').insert({
    order_id: orderId,
    provider: provider.id,
    external_ref: await nextExternalRef(orderId, o.public_ref),
    status: 'requested',
    status_rank: STATUS_RANK.requested,
    quoted_fee_kobo: paid,
    // The customer tops up the whole new delivery on top of what they paid.
    pending_fee_kobo: paid + q.feeKobo,
    pending_quote_id: q.quoteId,
  });
  const note = `Re-delivery costs ${formatNaira(q.feeKobo)}. Send the customer the link so they can pay or cancel.`;
  await db.from('orders').update({ attention: 'delivery_price_changed', attention_note: note }).eq('id', orderId);
  await db.from('order_events').insert({ order_id: orderId, from_status: o.status, to_status: o.status, actor: `owner:${ownerId}`, data: { redelivery_quote_kobo: q.feeKobo } });
  return { ok: true };
}
