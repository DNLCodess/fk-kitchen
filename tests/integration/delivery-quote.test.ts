import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

const alerts = vi.hoisted(() => [] as unknown[][]);
vi.mock('@/server/alerts/alerts', () => ({ raiseAlert: async (...a: unknown[]) => void alerts.push(a) }));

import { getStoreSettingsFresh } from '@/server/catalog/fresh';
import type { StoreSettings } from '@/server/catalog/types';
import { NoCapacityError } from '@/server/delivery/errors';
import { MockDeliveryProvider } from '@/server/delivery/mock';
import { locateAddress, quoteDelivery } from '@/server/delivery/quote';
import { FakeGeocoder } from '@/server/geo/geocoder';
import { adminClient, deleteTestOrders } from './clients';

const db = adminClient();
const KITCHEN = { lat: 7.3878, lng: 3.8964 };
let settings: StoreSettings;
const provider = () => new MockDeliveryProvider({ kitchen: KITCHEN, radiusKm: 10, id: 'test-mock' });
const ctx = (over: Record<string, unknown> = {}) => ({ ip: `test-${randomUUID()}`, settings, provider: provider(), ...over });
const items = [{ id: randomUUID(), qty: 2 }];

beforeAll(async () => {
  // Real settings with delivery switched on in memory only: the live row is never written.
  settings = { ...(await getStoreSettingsFresh()), deliveryEnabled: true, kitchenLat: KITCHEN.lat, kitchenLng: KITCHEN.lng, deliveryRadiusKm: 10 };
});
beforeEach(async () => {
  alerts.length = 0;
  MockDeliveryProvider.reset();
  await db.from('rate_limits').delete().like('key', 'quote-fail:%');
});
afterAll(async () => {
  await db.from('rate_limits').delete().like('key', 'quote-fail:%');
  await deleteTestOrders();
});

describe('delivery quotes', () => {
  test('a pin inside the radius returns a stored quote', async () => {
    const r = await quoteDelivery({ items, address: '12 Bodija Road', lat: 7.4352, lng: 3.9133 }, ctx());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const { data: q } = await db.from('delivery_quotes').select('provider, fee_kobo, dropoff_address, dropoff_lat, eta_min').eq('id', r.quoteId).single();
    expect(q).toMatchObject({ provider: 'test-mock', fee_kobo: r.feeKobo, dropoff_address: '12 Bodija Road', dropoff_lat: 7.4352, eta_min: r.etaMin });
    expect(new Date(r.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  test('a pin outside the radius is OUT_OF_AREA and stores nothing', async () => {
    const address = `Far ${randomUUID()}`;
    expect(await quoteDelivery({ items, address, lat: 7.52, lng: 3.9 }, ctx())).toEqual({ ok: false, error: 'OUT_OF_AREA' });
    const { count } = await db.from('delivery_quotes').select('*', { count: 'exact', head: true }).eq('dropoff_address', address);
    expect(count).toBe(0);
  });

  test('delivery switched off, or no kitchen pin, is DELIVERY_UNAVAILABLE', async () => {
    const at = { items, address: '12 Bodija Road', lat: 7.4352, lng: 3.9133 };
    expect(await quoteDelivery(at, ctx({ settings: { ...settings, deliveryEnabled: false } }))).toEqual({ ok: false, error: 'DELIVERY_UNAVAILABLE' });
    expect(await quoteDelivery(at, ctx({ settings: { ...settings, kitchenLat: null } }))).toEqual({ ok: false, error: 'DELIVERY_UNAVAILABLE' });
  });

  test('a too-short address is INVALID_ADDRESS', async () => {
    expect(await quoteDelivery({ items, address: 'x', lat: 7.4352, lng: 3.9133 }, ctx())).toEqual({ ok: false, error: 'INVALID_ADDRESS' });
  });

  test('provider failure is DELIVERY_UNAVAILABLE and the third in a row raises an alert', async () => {
    const at = { items, address: '12 Bodija Road', lat: 7.4352, lng: 3.9133 };
    for (let i = 0; i < 3; i++) {
      const p = provider();
      p.script({ getQuote: new NoCapacityError('none') });
      expect(await quoteDelivery(at, ctx({ provider: p }))).toEqual({ ok: false, error: 'DELIVERY_UNAVAILABLE' });
      expect(alerts.length).toBe(i < 2 ? 0 : 1);
    }
    expect(alerts[0][0]).toBe('delivery_down');
  });

  test('an address Nominatim cannot find is INVALID_ADDRESS', async () => {
    const geocoder = new FakeGeocoder({ 'bodija market': { lat: 7.43, lng: 3.91 } });
    expect(await locateAddress('Nowhere Street', { ip: `test-${randomUUID()}`, geocoder })).toEqual({ ok: false, error: 'INVALID_ADDRESS' });
    expect(await locateAddress('Bodija Market', { ip: `test-${randomUUID()}`, geocoder })).toEqual({ ok: true, point: { lat: 7.43, lng: 3.91 } });
  });
});
