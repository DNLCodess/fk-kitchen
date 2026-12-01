import 'server-only';
import { formatNaira } from '@/lib/money';
import { createAdminClient } from '@/lib/supabase/admin';
import { serverEnv } from '@/lib/env';
import { raiseAlert } from '@/server/alerts/alerts';
import { getStoreSettingsFresh } from '@/server/catalog/fresh';
import type { StoreSettings } from '@/server/catalog/types';
import { enqueueJob } from '@/server/jobs/queue';
import { BOOK_TIMEOUT_MS, FatalError, NoCapacityError, OutOfAreaError, PriceChangedError, RetryableError, withTimeout } from './errors';
import { ManualDeliveryProvider } from './manual';
import { priceDropoff } from './quote';
import { getDeliveryProvider, kitchenPoint, providerById } from './registry';
import { STATUS_RANK, type DeliveryProvider, type Quote } from './types';

type Deps = { provider?: DeliveryProvider | null; settings?: StoreSettings; now?: Date };
export type BookOutcome = 'booked' | 'held' | 'failed' | 'skipped';

// out_for_delivery: a re-delivery after a failed drop-off (E26).
const ACTIVE_ORDER = ['paid', 'preparing', 'ready', 'out_for_delivery'];
const DONE = ['booked', 'rider_assigned', 'picked_up', 'delivered'];
const ORDER_COLUMNS =
  'id, public_ref, status, fulfillment, quote_id, delivery_fee_kobo, delivery_address, delivery_lat, delivery_lng, delivery_notes, customer_name, customer_phone, env';

/** Queue a booking (spec §12 `book_delivery`). The dedupe key makes repeats harmless. */
export async function enqueueBooking(orderId: string, suffix?: string) {
  await enqueueJob('book_delivery', { orderId }, { dedupeKey: `book_delivery:${orderId}${suffix ? `:${suffix}` : ''}` });
}

/**
 * Book a rider for a paid delivery order with the price the customer agreed (FR-18, §11):
 * - an existing booking for this order ref is reused (a retry never books twice, §12);
 * - an expired quote is re-priced: the same or lower fee books (a lower one is logged), a higher one
 *   is held for the customer to choose (§11.4); the kitchen never pays the difference;
 * - no capacity, a fatal provider error or an empty wallet flag the owner instead of retrying;
 * - anything temporary throws, so the job runner retries.
 */
export async function bookDelivery(payload: { orderId?: unknown }, deps: Deps = {}): Promise<BookOutcome> {
  const db = createAdminClient();
  const now = deps.now ?? new Date();
  const { data: order } = await db.from('orders').select(ORDER_COLUMNS).eq('id', String(payload.orderId)).maybeSingle();
  if (!order || order.fulfillment !== 'delivery' || !ACTIVE_ORDER.includes(order.status)) return 'skipped';

  const settings = deps.settings ?? (await getStoreSettingsFresh());
  const row = await activeDelivery(order.id);
  if (row && DONE.includes(row.status)) return 'skipped';
  if (row && row.pending_fee_kobo !== null) return 'skipped'; // waiting for the customer's choice

  const provider = deps.provider !== undefined ? deps.provider : row ? providerById(row.provider, settings) : getDeliveryProvider(settings);
  const kitchen = kitchenPoint(settings);
  if (!provider || !kitchen) return flagFailed(order, 'No delivery company is connected. Use your own rider or switch to pickup.');

  const d = row ?? (await createDelivery(order, provider.id));
  const cap = Number(d.quoted_fee_kobo); // what the customer has paid for delivery

  const existing = await withTimeout(provider.findBooking(d.external_ref), BOOK_TIMEOUT_MS, 'Booking lookup');
  if (existing && !(await wasCancelled(order.id, existing.providerRef))) return markBooked(d.id, cap, existing, now, null);

  let quote: Quote;
  const { data: q } = order.quote_id
    ? await db.from('delivery_quotes').select('provider_quote_id, fee_kobo, eta_min, expires_at').eq('id', order.quote_id).maybeSingle()
    : { data: null };
  if (q && new Date(q.expires_at) > now && Number(q.fee_kobo) <= cap) {
    quote = { providerQuoteId: q.provider_quote_id ?? undefined, feeKobo: Number(q.fee_kobo), etaMin: q.eta_min ?? 0, expiresAt: new Date(q.expires_at) };
  } else {
    // E51: the quote ran out (the customer took a while to pay). Ask the company again.
    const fresh = await priceDropoff(provider, kitchen, { address: order.delivery_address ?? '', lat: order.delivery_lat ?? 0, lng: order.delivery_lng ?? 0 });
    if (!fresh.ok) {
      if (fresh.error === 'OUT_OF_AREA') return flagFailed(order, 'The delivery company no longer covers this address.');
      throw new RetryableError('Could not get a fresh delivery price');
    }
    if (fresh.feeKobo > cap) return hold(order, d.id, cap, fresh.feeKobo, fresh.quoteId);
    quote = { feeKobo: fresh.feeKobo, etaMin: fresh.etaMin, expiresAt: new Date(fresh.expiresAt) };
  }

  try {
    const booked = await withTimeout(
      provider.book({
        quote,
        orderRef: d.external_ref,
        pickupAt: provider.capabilities.scheduledPickup ? new Date(now.getTime() + settings.prepBufferMin * 60_000) : undefined,
        sender: { name: 'FK Kitchen', phone: settings.kitchenPhone },
        recipient: { name: order.customer_name, phone: order.customer_phone },
        notes: order.delivery_notes ?? undefined,
      }),
      BOOK_TIMEOUT_MS,
      'Booking',
    );
    if (booked.bookedFeeKobo > cap) return hold(order, d.id, cap, booked.bookedFeeKobo, null);
    const pickupAt = provider.capabilities.scheduledPickup ? new Date(now.getTime() + settings.prepBufferMin * 60_000) : null;
    return markBooked(d.id, cap, booked, now, pickupAt);
  } catch (e) {
    if (e instanceof PriceChangedError) {
      if (e.newFeeKobo > cap) {
        // Hold with a fresh quote at the new price, so a top-up books with it (best effort).
        const fresh = await priceDropoff(provider, kitchen, { address: order.delivery_address ?? '', lat: order.delivery_lat ?? 0, lng: order.delivery_lng ?? 0 }).catch(() => null);
        const usable = fresh?.ok && fresh.feeKobo <= e.newFeeKobo ? fresh : null;
        return hold(order, d.id, cap, e.newFeeKobo, usable ? usable.quoteId : null);
      }
      throw new RetryableError('The price moved but is still within what the customer paid: retry');
    }
    if (e instanceof NoCapacityError || e instanceof OutOfAreaError) return flagFailed(order, e.message);
    if (e instanceof FatalError) return flagFailed(order, e.reason);
    throw e;
  }
}

/**
 * A top-up for a held delivery was paid (§11.4): the customer has now agreed the new fee. Move the
 * hold onto the delivery and book. Idempotent: a second confirmation finds no hold.
 */
export async function applyTopUp(orderId: string): Promise<void> {
  const db = createAdminClient();
  const { data: d } = await db
    .from('deliveries')
    .select('id, pending_fee_kobo, pending_quote_id')
    .eq('order_id', orderId)
    .not('status', 'in', '(failed,cancelled)')
    .not('pending_fee_kobo', 'is', null)
    .maybeSingle();
  if (!d) return;
  const { data: moved } = await db
    .from('deliveries')
    .update({ quoted_fee_kobo: d.pending_fee_kobo!, pending_fee_kobo: null, pending_quote_id: null })
    .eq('id', d.id)
    .eq('pending_fee_kobo', d.pending_fee_kobo!)
    .select('id');
  if (!moved?.length) return;
  if (d.pending_quote_id) await db.from('orders').update({ quote_id: d.pending_quote_id }).eq('id', orderId);
  await db.from('orders').update({ attention: null, attention_note: null }).eq('id', orderId).eq('attention', 'delivery_price_changed');
  const { data: o } = await db.from('orders').select('status').eq('id', orderId).single();
  await db.from('order_events').insert({ order_id: orderId, from_status: o!.status, to_status: o!.status, actor: 'customer', data: { delivery_top_up_to_kobo: d.pending_fee_kobo } });
  await enqueueBooking(orderId, 'topup');
}

/**
 * E30: the kitchen cancels after a rider was booked. Cancel with the company once and record its
 * fee against the order (the kitchen bears it). A failed cancel is flagged for the owner to phone.
 */
export async function cancelBookedDelivery(orderId: string, deps: { settings?: StoreSettings; providerFor?: (id: string) => DeliveryProvider | null } = {}): Promise<void> {
  const db = createAdminClient();
  const row = await activeDelivery(orderId);
  if (!row) return;
  const { data: d } = await db.from('deliveries').select('provider_ref').eq('id', row.id).single();
  const providerRef = d?.provider_ref;
  // Claim the row first so a double tap can't cancel twice.
  const { data: claimed } = await db
    .from('deliveries')
    .update({ status: 'cancelled', status_rank: STATUS_RANK.cancelled, pending_fee_kobo: null, pending_quote_id: null })
    .eq('id', row.id)
    .not('status', 'in', '(failed,cancelled)')
    .select('id');
  if (!claimed?.length || !providerRef || row.status === 'requested') return;
  const settings = deps.settings ?? (await getStoreSettingsFresh());
  const provider = (deps.providerFor ?? ((id: string) => providerById(id, settings)))(row.provider);
  try {
    if (!provider) throw new FatalError(`No adapter for ${row.provider}`);
    const { cancellationFeeKobo } = await withTimeout(provider.cancel(providerRef), BOOK_TIMEOUT_MS, 'Cancel delivery');
    await db.from('deliveries').update({ cancellation_fee_kobo: cancellationFeeKobo }).eq('id', row.id);
  } catch (e) {
    const note = `The rider booking could not be cancelled with the delivery company (${e instanceof Error ? e.message : String(e)}). Call them to cancel.`;
    await db.from('orders').update({ attention: 'delivery_failed', attention_note: note }).eq('id', orderId);
  }
}

/** Job dead hook: retries ran out (spec §12 "On final failure"). */
export async function bookingKeptFailing(payload: Record<string, unknown>, lastError: string): Promise<void> {
  const { data: order } = await createAdminClient().from('orders').select(ORDER_COLUMNS).eq('id', String(payload.orderId)).maybeSingle();
  if (order) await flagFailed(order, `Booking kept failing (${lastError}). Retry, use your own rider, or switch to pickup.`);
}

/**
 * Owner action (spec §9.4 `retryDelivery`): try the company again, or hand it to the kitchen's own
 * rider at the fee the customer paid.
 */
export async function retryDelivery(orderId: string, ownerId: string, mode: 'provider' | 'manual', deps: Deps = {}): Promise<{ ok: boolean }> {
  const db = createAdminClient();
  const { data: order } = await db.from('orders').select(`${ORDER_COLUMNS}, attention`).eq('id', orderId).maybeSingle();
  if (!order || order.env !== serverEnv().appEnv || order.fulfillment !== 'delivery' || !ACTIVE_ORDER.includes(order.status)) return { ok: false };
  const row = await activeDelivery(orderId);
  if (row && DONE.includes(row.status)) return { ok: false };

  if (mode === 'manual') {
    const settings = deps.settings ?? (await getStoreSettingsFresh());
    const kitchen = kitchenPoint(settings);
    if (!kitchen) return { ok: false };
    if (row) await db.from('deliveries').update({ status: 'cancelled', status_rank: STATUS_RANK.cancelled, pending_fee_kobo: null, pending_quote_id: null }).eq('id', row.id);
    const fee = row ? Number(row.quoted_fee_kobo) : Number(order.delivery_fee_kobo);
    const manual = new ManualDeliveryProvider({ kitchen, bands: settings.manualDeliveryBands, radiusKm: settings.deliveryRadiusKm, prepBufferMin: settings.prepBufferMin });
    const externalRef = await nextExternalRef(order.id, order.public_ref);
    const booked = await manual.book({ quote: { feeKobo: fee, etaMin: 0, expiresAt: new Date() }, orderRef: externalRef, sender: { name: 'FK Kitchen', phone: settings.kitchenPhone }, recipient: { name: order.customer_name, phone: order.customer_phone } });
    await db.from('deliveries').insert({
      order_id: orderId,
      provider: 'manual',
      provider_ref: booked.providerRef,
      external_ref: externalRef,
      status: 'booked',
      status_rank: STATUS_RANK.booked,
      quoted_fee_kobo: fee,
      booked_fee_kobo: fee,
      last_status_at: new Date().toISOString(),
    });
  } else {
    if (row) await db.from('deliveries').update({ pending_fee_kobo: null, pending_quote_id: null }).eq('id', row.id);
    await enqueueBooking(orderId, `retry-${Date.now()}`);
  }
  await db.from('orders').update({ attention: null, attention_note: null }).eq('id', orderId);
  await db.from('order_events').insert({
    order_id: orderId,
    from_status: order.status,
    to_status: order.status,
    actor: `owner:${ownerId}`,
    data: { delivery_retry: mode, attention_resolved: order.attention },
  });
  return { ok: true };
}

// --- helpers ---

type OrderRow = { id: string; public_ref: string; delivery_fee_kobo: number };

/** A booking the company already cancelled or failed is never revived by the lookup. */
async function wasCancelled(orderId: string, providerRef: string) {
  const { data } = await createAdminClient().from('deliveries').select('id').eq('order_id', orderId).eq('provider_ref', providerRef).in('status', ['cancelled', 'failed']).limit(1);
  return Boolean(data?.length);
}

async function activeDelivery(orderId: string) {
  const { data } = await createAdminClient()
    .from('deliveries')
    .select('id, provider, status, quoted_fee_kobo, pending_fee_kobo, external_ref')
    .eq('order_id', orderId)
    .not('status', 'in', '(failed,cancelled)')
    .maybeSingle();
  return data;
}

/**
 * Each delivery attempt has its own external id (FK-XXXX, then FK-XXXX-2, …), so a re-booking is
 * never mistaken for the failed or cancelled booking before it (§12 idempotency).
 */
export async function nextExternalRef(orderId: string, publicRef: string): Promise<string> {
  const { count } = await createAdminClient().from('deliveries').select('*', { count: 'exact', head: true }).eq('order_id', orderId);
  return count ? `${publicRef}-${count + 1}` : publicRef;
}

async function createDelivery(order: OrderRow, providerId: string) {
  const db = createAdminClient();
  const { data, error } = await db
    .from('deliveries')
    .insert({
      order_id: order.id,
      provider: providerId,
      external_ref: await nextExternalRef(order.id, order.public_ref),
      quoted_fee_kobo: Number(order.delivery_fee_kobo),
      status: 'requested',
      status_rank: STATUS_RANK.requested,
    })
    .select('id, provider, status, quoted_fee_kobo, pending_fee_kobo, external_ref')
    .single();
  if (!error) return data;
  // Another run created it first (one active delivery per order).
  if (error.code === '23505') return (await activeDelivery(order.id))!;
  throw new Error(`Could not create the delivery: ${error.message}`);
}

async function markBooked(
  deliveryId: string,
  cap: number,
  booked: { providerRef: string; bookedFeeKobo: number; trackingUrl?: string },
  now: Date,
  pickupAt: Date | null,
): Promise<BookOutcome> {
  await createAdminClient()
    .from('deliveries')
    .update({
      status: 'booked',
      status_rank: STATUS_RANK.booked,
      provider_ref: booked.providerRef,
      booked_fee_kobo: booked.bookedFeeKobo,
      tracking_url: booked.trackingUrl ?? null,
      pickup_at: pickupAt?.toISOString() ?? null,
      // D5 default: a lower price is kept by the kitchen and logged.
      price_difference_kobo: booked.bookedFeeKobo < cap ? cap - booked.bookedFeeKobo : null,
      last_status_at: now.toISOString(),
    })
    .eq('id', deliveryId);
  return 'booked';
}

async function hold(order: OrderRow, deliveryId: string, cap: number, newFeeKobo: number, quoteId: string | null): Promise<BookOutcome> {
  const db = createAdminClient();
  await db.from('deliveries').update({ pending_fee_kobo: newFeeKobo, pending_quote_id: quoteId }).eq('id', deliveryId);
  const note = `Delivery price changed from ${formatNaira(cap)} to ${formatNaira(newFeeKobo)}. The customer can pay the difference, switch to pickup, or cancel.`;
  await db.from('orders').update({ attention: 'delivery_price_changed', attention_note: note }).eq('id', order.id);
  await raiseAlert('delivery_price_changed', order.id, { ref: order.public_ref, detail: note });
  return 'held';
}

async function flagFailed(order: OrderRow, reason: string): Promise<BookOutcome> {
  await createAdminClient().from('orders').update({ attention: 'delivery_booking_failed', attention_note: reason }).eq('id', order.id);
  await raiseAlert('delivery_booking_failed', order.id, { ref: order.public_ref, detail: reason });
  return 'failed';
}
