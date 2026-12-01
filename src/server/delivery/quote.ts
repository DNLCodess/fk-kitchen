import 'server-only';
import { serverEnv } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import { raiseAlert } from '@/server/alerts/alerts';
import { getMenuFresh, getStoreSettingsFresh } from '@/server/catalog/fresh';
import type { StoreSettings } from '@/server/catalog/types';
import { getGeocoder, type Geocoder } from '@/server/geo/geocoder';
import { rateLimit } from '@/server/security/rate-limit';
import { inServiceArea } from './distance';
import { OutOfAreaError, QUOTE_TIMEOUT_MS, withTimeout } from './errors';
import { getDeliveryProvider, kitchenPoint } from './registry';
import type { DeliveryProvider, Point } from './types';

export type QuoteInput = { items: { id: string; qty: number }[]; address: string; lat: number; lng: number };
export type QuoteResult =
  | { ok: true; quoteId: string; feeKobo: number; etaMin: number; expiresAt: string }
  | { ok: false; error: 'OUT_OF_AREA' | 'DELIVERY_UNAVAILABLE' | 'RATE_LIMITED' | 'INVALID_ADDRESS' };
export type QuoteCtx = { ip: string; now?: Date; settings?: StoreSettings; provider?: DeliveryProvider | null };

/** Three provider failures within this window raise one owner alert (E9). */
const FAIL_WINDOW_SEC = 600;

/** The delivery company's live price for a confirmed pin, stored so Pay can use it (FR-7, §10.1). */
export async function quoteDelivery(input: QuoteInput, ctx: QuoteCtx): Promise<QuoteResult> {
  const settings = ctx.settings ?? (await getStoreSettingsFresh());
  const kitchen = kitchenPoint(settings);
  const provider = ctx.provider === undefined ? getDeliveryProvider(settings) : ctx.provider;
  if (!settings.deliveryEnabled || !kitchen || !provider) return { ok: false, error: 'DELIVERY_UNAVAILABLE' };

  const address = input.address.trim();
  if (address.length < 3 || address.length > 200) return { ok: false, error: 'INVALID_ADDRESS' };
  const pin: Point = { lat: input.lat, lng: input.lng };
  if (!inServiceArea(pin, kitchen, settings.deliveryRadiusKm)) return { ok: false, error: 'OUT_OF_AREA' };
  if (!(await rateLimit(`quote:ip:${ctx.ip}`, 10, 60)).ok) return { ok: false, error: 'RATE_LIMITED' };

  const r = await priceDropoff(provider, kitchen, { ...pin, address }, await parcels(input.items));
  if (!r.ok) return r;
  return { ok: true, quoteId: r.quoteId, feeKobo: r.feeKobo, etaMin: r.etaMin, expiresAt: r.expiresAt };
}

/**
 * Ask the provider and store the quote. Shared with Pay-time re-quotes and booking-time re-quotes,
 * which already know the dropoff.
 */
export async function priceDropoff(
  provider: DeliveryProvider,
  kitchen: Point,
  dropoff: Point & { address: string },
  items: { name: string; qty: number }[] = [],
): Promise<(QuoteResult & { ok: true }) | { ok: false; error: 'OUT_OF_AREA' | 'DELIVERY_UNAVAILABLE' }> {
  let quote;
  try {
    quote = await withTimeout(provider.getQuote({ pickup: kitchen, dropoff, items }), QUOTE_TIMEOUT_MS, 'Delivery quote');
  } catch (e) {
    if (e instanceof OutOfAreaError) return { ok: false, error: 'OUT_OF_AREA' };
    await noteFailure(e);
    return { ok: false, error: 'DELIVERY_UNAVAILABLE' };
  }
  const { data, error } = await createAdminClient()
    .from('delivery_quotes')
    .insert({
      provider: provider.id,
      provider_quote_id: quote.providerQuoteId ?? null,
      dropoff_address: dropoff.address,
      dropoff_lat: dropoff.lat,
      dropoff_lng: dropoff.lng,
      fee_kobo: quote.feeKobo,
      eta_min: quote.etaMin,
      expires_at: quote.expiresAt.toISOString(),
      raw: { providerQuoteId: quote.providerQuoteId ?? null } as never,
    })
    .select('id')
    .single();
  if (error) throw new Error(`Could not store the delivery quote: ${error.message}`);
  return { ok: true, quoteId: data.id, feeKobo: quote.feeKobo, etaMin: quote.etaMin, expiresAt: quote.expiresAt.toISOString() };
}

async function noteFailure(e: unknown) {
  const env = serverEnv().appEnv;
  const counted = await rateLimit(`quote-fail:${env}`, 2, FAIL_WINDOW_SEC);
  if (!counted.ok) {
    const hour = new Date().toISOString().slice(0, 13);
    await raiseAlert('delivery_down', `${env}:${hour}`, { detail: `Delivery quotes are failing (${e instanceof Error ? e.message : String(e)}). Consider manual mode.` });
  }
}

async function parcels(items: QuoteInput['items']) {
  const names = new Map((await getMenuFresh()).map((m) => [m.id, m.name]));
  return items.map((i) => ({ name: names.get(i.id) ?? 'Moinmoin', qty: i.qty }));
}

/** One geocode per "Find on map" tap (E8). */
export async function locateAddress(
  address: string,
  ctx: { ip: string; geocoder?: Geocoder },
): Promise<{ ok: true; point: Point } | { ok: false; error: 'INVALID_ADDRESS' | 'RATE_LIMITED' | 'DELIVERY_UNAVAILABLE' }> {
  const q = address.trim();
  if (q.length < 3 || q.length > 200) return { ok: false, error: 'INVALID_ADDRESS' };
  if (!(await rateLimit(`locate:ip:${ctx.ip}`, 10, 60)).ok) return { ok: false, error: 'RATE_LIMITED' };
  try {
    const point = await (ctx.geocoder ?? getGeocoder()).search(q);
    return point ? { ok: true, point } : { ok: false, error: 'INVALID_ADDRESS' };
  } catch {
    return { ok: false, error: 'DELIVERY_UNAVAILABLE' };
  }
}
