import { describe, expect, test } from 'vitest';
import { parseDeliveryPatch, parseSettingsPatch } from '@/server/admin/settings-rules';
import { heroLine } from '@/lib/store-copy';

const valid = { openTime: '09:00', closeTime: '17:00', prepBufferMin: 15, maxQtyPerItem: 20, maxItemsPerOrder: 50, kitchenPhone: '0905 944 5993', pickupEnabled: true, deliveryRadiusKm: 10 };

describe('settings validation', () => {
  test('normalises the kitchen phone to +234', () => {
    const r = parseSettingsPatch(valid);
    expect(r.ok && r.patch.kitchen_phone).toBe('+2349059445993');
  });
  test('closing time must be after opening time', () => {
    expect(parseSettingsPatch({ ...valid, openTime: '18:00' })).toMatchObject({ ok: false, fields: ['closeTime'] });
  });
  test.each([
    ['prepBufferMin', 300],
    ['maxQtyPerItem', 0],
    ['deliveryRadiusKm', 40],
    ['kitchenPhone', '12345'],
  ])('rejects a bad %s', (k, v) => {
    expect(parseSettingsPatch({ ...valid, [k]: v }).ok).toBe(false);
  });
});

test('the hero shows the owner\'s closure message when ordering is switched off (E36)', () => {
  expect(heroLine('Not taking orders right now', { delivery: false, closedMessage: 'Closed for the public holiday. Back on Monday.' })).toBe('Closed for the public holiday. Back on Monday.');
  expect(heroLine('Ordering opens at 9am', { delivery: false, closedMessage: 'Back Monday' })).toMatch(/^We're closed right now/);
});

describe('delivery settings (FR-21, FR-30)', () => {
  const PIN = { kitchenLat: 7.3878, kitchenLng: 3.8964 };
  const BANDS = [
    { upToKm: 3, feeKobo: 100000 },
    { upToKm: 6, feeKobo: 150000 },
  ];
  const ok = (over: Record<string, unknown> = {}) => parseDeliveryPatch({ deliveryEnabled: true, deliveryMode: 'manual', ...PIN, manualDeliveryBands: BANDS, ...over }, { radiusKm: 10, companyConnected: true });

  test('a valid own-rider setup becomes a DB patch', () => {
    expect(ok()).toEqual({ ok: true, patch: { delivery_enabled: true, delivery_mode: 'manual', kitchen_lat: 7.3878, kitchen_lng: 3.8964, manual_delivery_bands: BANDS } });
  });
  test('bands must ascend and stay within the radius', () => {
    expect(ok({ manualDeliveryBands: [BANDS[1], BANDS[0]] })).toEqual({ ok: false, fields: ['manualDeliveryBands'] });
    expect(ok({ manualDeliveryBands: [{ upToKm: 12, feeKobo: 100000 }] })).toEqual({ ok: false, fields: ['manualDeliveryBands'] });
    expect(ok({ manualDeliveryBands: [{ upToKm: 3, feeKobo: 0 }] })).toEqual({ ok: false, fields: ['manualDeliveryBands'] });
  });
  test('kitchen pin must be in Ibadan', () => {
    expect(ok({ kitchenLat: 6.5244, kitchenLng: 3.3792 })).toEqual({ ok: false, fields: ['kitchenPin'] });
  });
  test("delivery can't be switched on without a pin", () => {
    expect(ok({ kitchenLat: null, kitchenLng: null })).toEqual({ ok: false, fields: ['deliveryEnabled'] });
    expect(ok({ kitchenLat: null, kitchenLng: null, deliveryEnabled: false })).toMatchObject({ ok: true });
  });
  test('company mode can only be switched on once a company is connected (D1)', () => {
    expect(parseDeliveryPatch({ deliveryEnabled: true, deliveryMode: 'provider', ...PIN, manualDeliveryBands: [] }, { radiusKm: 10, companyConnected: false })).toEqual({ ok: false, fields: ['deliveryMode'] });
    expect(parseDeliveryPatch({ deliveryEnabled: true, deliveryMode: 'provider', ...PIN, manualDeliveryBands: [] }, { radiusKm: 10, companyConnected: true })).toMatchObject({ ok: true });
  });
  test('own-rider mode needs prices; company mode does not', () => {
    expect(ok({ manualDeliveryBands: [] })).toEqual({ ok: false, fields: ['manualDeliveryBands'] });
    expect(ok({ manualDeliveryBands: [], deliveryMode: 'provider' })).toMatchObject({ ok: true });
  });
});
