// Runs against the live FK-Kitchen database: every order created here is a marked test order
// and is deleted afterwards.
import { afterAll, describe, expect, test, vi } from 'vitest';
import { ConflictError, InvalidTransitionError } from '@/lib/errors';
import { transitionOrder } from '@/server/orders/transition';
import { adminClient, deleteTestOrders, seedOrder } from './clients';

afterAll(deleteTestOrders);

describe('transitionOrder', () => {
  test('pending_payment → paid bumps the version, stamps paid_at and logs one event', async () => {
    const db = adminClient();
    const orderId = await seedOrder();
    const res = await transitionOrder(db, {
      orderId, from: 'pending_payment', to: 'paid', expectedVersion: 0, actor: 'system', fulfillment: 'pickup',
    });
    expect(res).toEqual({ version: 1 });
    const { data: order } = await db.from('orders').select('status, version, paid_at').eq('id', orderId).single();
    expect(order!.status).toBe('paid');
    expect(order!.version).toBe(1);
    expect(order!.paid_at).not.toBeNull();
    const { data: events } = await db.from('order_events').select('from_status, to_status, actor').eq('order_id', orderId);
    expect(events).toEqual([{ from_status: 'pending_payment', to_status: 'paid', actor: 'system' }]);
  });

  test('a stale version is rejected with ConflictError and changes nothing', async () => {
    const db = adminClient();
    const orderId = await seedOrder();
    const input = { orderId, from: 'pending_payment', to: 'paid', expectedVersion: 0, actor: 'system', fulfillment: 'pickup' } as const;
    await transitionOrder(db, input);
    await expect(transitionOrder(db, input)).rejects.toBeInstanceOf(ConflictError);
    const { count } = await db.from('order_events').select('*', { count: 'exact', head: true }).eq('order_id', orderId);
    expect(count).toBe(1);
  });

  test('a stale "from" status is a conflict too', async () => {
    const db = adminClient();
    const orderId = await seedOrder();
    await expect(
      transitionOrder(db, { orderId, from: 'paid', to: 'preparing', expectedVersion: 0, actor: 'owner', fulfillment: 'pickup' }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  test('a forbidden transition throws InvalidTransitionError without touching the database', async () => {
    const db = adminClient();
    const rpc = vi.spyOn(db, 'rpc');
    await expect(
      transitionOrder(db, { orderId: '00000000-0000-0000-0000-000000000000', from: 'paid', to: 'delivered', expectedVersion: 0, actor: 'owner', fulfillment: 'delivery' }),
    ).rejects.toBeInstanceOf(InvalidTransitionError);
    expect(rpc).not.toHaveBeenCalled();
  });

  test('anonymous visitors cannot call transition_order', async () => {
    const { anonClient } = await import('./clients');
    const { error } = await anonClient().rpc('transition_order' as never, {
      p_order_id: '00000000-0000-0000-0000-000000000000', p_from: 'paid', p_to: 'preparing', p_expected_version: 0, p_actor: 'x',
    } as never);
    expect(error).not.toBeNull();
  });
});
