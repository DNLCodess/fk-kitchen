import { describe, expect, test } from 'vitest';
import { parseSettingsPatch } from '@/server/admin/settings-rules';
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
