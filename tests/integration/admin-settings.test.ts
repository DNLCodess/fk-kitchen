import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';

const tagged = vi.hoisted(() => [] as string[]);
vi.mock('next/cache', () => ({ updateTag: (t: string) => tagged.push(t), revalidateTag: (t: string) => tagged.push(t) }));

import { setAcceptingOrders, updateSettings } from '@/server/admin/settings';
import { adminClient } from './clients';

const db = adminClient();

// FK-Kitchen is also production: the whole settings row must be exactly as we found it.
let original: Record<string, unknown>;
beforeAll(async () => {
  original = (await db.from('store_settings').select('*').single()).data!;
});
/** Put back every column exactly as it was (not just the ones a test meant to change). */
async function restore() {
  const row: Record<string, unknown> = { ...original };
  delete row.id;
  delete row.updated_at;
  await db.from('store_settings').update(row as never).eq('id', true);
}
afterAll(async () => {
  await restore();
  const { data: now } = await db.from('store_settings').select('*').single();
  const without = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'updated_at'));
  expect(without(now!)).toEqual(without(original));
});

describe('settings', () => {
  test('setAcceptingOrders switches ordering and refreshes the public site', async () => {
    try {
      expect(await setAcceptingOrders(false)).toEqual({ ok: true });
      expect((await db.from('store_settings').select('accepting_orders').single()).data!.accepting_orders).toBe(false);
      expect(tagged).toContain('store-settings');
    } finally {
      await restore();
    }
  });

  test('updateSettings saves validated values and restores cleanly', async () => {
    tagged.length = 0;
    try {
      // Deliberately different from the live values, so a partial restore would be caught.
      const r = await updateSettings({ openTime: '08:30', closeTime: '18:15', prepBufferMin: 25, maxQtyPerItem: 19, maxItemsPerOrder: 49, kitchenPhone: '0803 000 0001', pickupEnabled: false, deliveryRadiusKm: 12, closedMessage: 'Back Monday' });
      expect(r).toEqual({ ok: true });
      const { data } = await db.from('store_settings').select('prep_buffer_min, closed_message').single();
      expect(data).toEqual({ prep_buffer_min: 25, closed_message: 'Back Monday' });
      expect(tagged).toContain('store-settings');
    } finally {
      await restore();
    }
  });
});
