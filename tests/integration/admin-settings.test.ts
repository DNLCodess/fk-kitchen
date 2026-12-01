import { describe, expect, test, vi } from 'vitest';

const tagged = vi.hoisted(() => [] as string[]);
vi.mock('next/cache', () => ({ updateTag: (t: string) => tagged.push(t), revalidateTag: (t: string) => tagged.push(t) }));

import { setAcceptingOrders } from '@/server/admin/settings';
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
});
