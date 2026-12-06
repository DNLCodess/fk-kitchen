import { getStoreSettingsFresh } from '@/server/catalog/fresh';
import type { StoreSettings } from '@/server/catalog/types';
import { MockDeliveryProvider } from '@/server/delivery/mock';
import { adminClient, seedOrder } from './clients';

export const KITCHEN = { lat: 7.3878, lng: 3.8964 };
export const BODIJA = { lat: 7.4352, lng: 3.9133 };

/** Live settings with delivery switched on in memory only: the shared row is never written. */
export async function deliverySettings(over: Partial<StoreSettings> = {}): Promise<StoreSettings> {
  return { ...(await getStoreSettingsFresh()), deliveryEnabled: true, kitchenLat: KITCHEN.lat, kitchenLng: KITCHEN.lng, deliveryRadiusKm: 10, prepBufferMin: 15, ...over };
}
export const mockProvider = () => new MockDeliveryProvider({ kitchen: KITCHEN, radiusKm: 10, id: 'test-mock' });

/** A test delivery order paying `paidFee`, on a stored quote (provider 'test-mock'). */
export async function deliveryOrder(opts: { paidFee: number; quoteFee?: number; ttlMs?: number; status?: string; phone?: string }) {
  const db = adminClient();
  const { data: q } = await db
    .from('delivery_quotes')
    .insert({ provider: 'test-mock', dropoff_address: '12 Bodija Road', dropoff_lat: BODIJA.lat, dropoff_lng: BODIJA.lng, fee_kobo: opts.quoteFee ?? opts.paidFee, eta_min: 30, expires_at: new Date(Date.now() + (opts.ttlMs ?? 20 * 60_000)).toISOString() })
    .select('id')
    .single();
  return seedOrder({
    status: opts.status ?? 'paid',
    env: 'local', // the column defaults to production; jobs and polling only see their own env
    fulfillment: 'delivery',
    delivery_address: '12 Bodija Road',
    delivery_lat: BODIJA.lat,
    delivery_lng: BODIJA.lng,
    delivery_notes: 'Blue gate',
    quote_id: q!.id,
    delivery_fee_kobo: opts.paidFee,
    total_kobo: 90000 + opts.paidFee + 1371,
    ...(opts.phone ? { customer_phone: opts.phone } : {}),
  });
}
