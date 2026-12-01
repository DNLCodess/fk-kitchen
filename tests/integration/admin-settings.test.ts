import { describe, expect, test, vi } from 'vitest';

const tagged = vi.hoisted(() => [] as string[]);
vi.mock('next/cache', () => ({ updateTag: (t: string) => tagged.push(t), revalidateTag: (t: string) => tagged.push(t) }));

import { setAcceptingOrders, updateSettings } from '@/server/admin/settings';
import { adminClient } from './clients';

const db = adminClient();

describe('settings', () => {
  test('setAcceptingOrders switches ordering and refreshes the public site', async () => {
    const { data: before } = await db.from('store_settings').select('accepting_orders').single();
    try {
      expect(await setAcceptingOrders(false)).toEqual({ ok: true });
      expect((await db.from('store_settings').select('accepting_orders').single()).data!.accepting_orders).toBe(false);
      expect(tagged).toContain('store-settings');
    } finally {
      await db.from('store_settings').update({ accepting_orders: before!.accepting_orders }).eq('id', true);
    }
  });

  test('updateSettings saves validated values and restores cleanly', async () => {
    const { data: before } = await db.from('store_settings').select('prep_buffer_min, closed_message').single();
    tagged.length = 0;
    try {
      const r = await updateSettings({ openTime: '09:00', closeTime: '17:00', prepBufferMin: 25, maxQtyPerItem: 20, maxItemsPerOrder: 50, kitchenPhone: '0905 944 5993', pickupEnabled: true, deliveryRadiusKm: 10, closedMessage: 'Back Monday' });
      expect(r).toEqual({ ok: true });
      const { data } = await db.from('store_settings').select('prep_buffer_min, closed_message').single();
      expect(data).toEqual({ prep_buffer_min: 25, closed_message: 'Back Monday' });
      expect(tagged).toContain('store-settings');
    } finally {
      await db.from('store_settings').update(before!).eq('id', true);
    }
  });
});
