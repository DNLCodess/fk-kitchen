import { afterAll, describe, expect, test } from 'vitest';
import { adminClient, anonClient, deleteTestOrders, deleteTestUsers, ownerClient, seedOrder } from './clients';

afterAll(deleteTestUsers);

const TABLES = ['orders', 'order_items', 'order_events', 'payments', 'refunds', 'deliveries', 'menu_items', 'store_settings', 'jobs', 'admins'] as const;

describe('owner access (RLS)', () => {
  test.each(TABLES)('anonymous visitors still read nothing from %s', async (t) => {
    const { data } = await anonClient().from(t).select('*').limit(1);
    expect(data ?? []).toHaveLength(0);
  });

  test('a signed-in kitchen admin can read orders, items and events', async () => {
    const id = await seedOrder({ env: 'local' });
    const o = await ownerClient();
    try {
      const { data } = await o.client.from('orders').select('id, order_items(id), order_events(id)').eq('id', id).single();
      expect(data!.id).toBe(id);
      const { data: menu } = await o.client.from('menu_items').select('id');
      expect(menu!.length).toBeGreaterThan(0);
    } finally {
      await o.cleanup();
      await deleteTestOrders();
    }
  });

  test('a signed-in user who is not an admin reads nothing', async () => {
    const id = await seedOrder({ env: 'local' });
    const u = await ownerClient({ admin: false });
    try {
      const { data } = await u.client.from('orders').select('id').eq('id', id);
      expect(data ?? []).toHaveLength(0);
    } finally {
      await u.cleanup();
      await deleteTestOrders();
    }
  });

  test('an admin cannot write orders directly (writes go through the server)', async () => {
    const id = await seedOrder({ env: 'local' });
    const o = await ownerClient();
    try {
      const { data } = await o.client.from('orders').update({ status: 'cancelled' }).eq('id', id).select('id');
      expect(data ?? []).toHaveLength(0);
      const { data: still } = await adminClient().from('orders').select('status').eq('id', id).single();
      expect(still!.status).toBe('pending_payment');
    } finally {
      await o.cleanup();
      await deleteTestOrders();
    }
  });
});
