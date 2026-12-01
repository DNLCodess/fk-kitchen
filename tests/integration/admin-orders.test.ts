import { afterAll, describe, expect, test } from 'vitest';
import { advanceOrder, loadBoard, loadOrderDetail, resolveAttention } from '@/server/admin/orders';
import { adminClient, deleteTestOrders, seedOrder } from './clients';

const db = adminClient();
afterAll(deleteTestOrders);

/** A test order in this environment, moved to `status` through the real transition function. */
async function order(status: 'paid' | 'pending_payment' | 'expired', over: Record<string, unknown> = {}) {
  const id = await seedOrder({ env: 'local', ...over });
  if (status !== 'pending_payment') {
    await db.rpc('transition_order', { p_order_id: id, p_from: 'pending_payment', p_to: status, p_expected_version: 0, p_actor: 'test' });
  }
  return id;
}

describe('owner order services', () => {
  test('loadBoard shows paid orders and excludes pending_payment, expired and other environments', async () => {
    const paid = await order('paid');
    const pending = await order('pending_payment');
    const expired = await order('expired');
    const prod = await order('paid', { env: 'production' });
    const { orders } = await loadBoard();
    const ids = orders.map((o) => o.id);
    expect(ids).toContain(paid);
    for (const hidden of [pending, expired, prod]) expect(ids).not.toContain(hidden);
    const card = orders.find((o) => o.id === paid)!;
    expect(card).toMatchObject({ status: 'paid', version: 1, fulfillment: 'pickup' });
  });

  test('advanceOrder moves paid→preparing with one owner event', async () => {
    const id = await order('paid');
    expect(await advanceOrder(id, 'preparing', 1, 'owner-1')).toEqual({ ok: true, version: 2 });
    const { data } = await db.from('order_events').select('actor').eq('order_id', id).eq('to_status', 'preparing');
    expect(data).toEqual([{ actor: 'owner:owner-1' }]);
  });

  test('stale action returns CONFLICT', async () => {
    const id = await order('paid');
    const [a, b] = await Promise.all([advanceOrder(id, 'preparing', 1, 'phone'), advanceOrder(id, 'preparing', 1, 'tablet')]);
    expect([a, b].filter((r) => r.ok)).toHaveLength(1);
    expect([a, b].filter((r) => !r.ok)).toEqual([{ ok: false, error: 'CONFLICT' }]);
  });

  test('a disallowed move returns INVALID', async () => {
    const id = await order('paid');
    expect(await advanceOrder(id, 'picked_up', 1, 'o')).toEqual({ ok: false, error: 'INVALID' });
  });

  test('resolveAttention cook keeps paid, clears the flag and records why', async () => {
    const id = await order('paid');
    await db.from('orders').update({ attention: 'late_payment', attention_note: 'late' }).eq('id', id);
    expect(await resolveAttention(id, 'cook', 'o1')).toEqual({ ok: true });
    const { data: o } = await db.from('orders').select('status, attention, attention_note').eq('id', id).single();
    expect(o).toEqual({ status: 'paid', attention: null, attention_note: null });
    const { data: ev } = await db.from('order_events').select('from_status, to_status, data').eq('order_id', id).not('data->attention_resolved', 'is', null);
    expect(ev).toEqual([{ from_status: 'paid', to_status: 'paid', data: { attention_resolved: 'late_payment', action: 'cook' } }]);
  });

  test('loadOrderDetail includes the history and payment', async () => {
    const id = await order('paid');
    const d = await loadOrderDetail(id);
    expect(d!.events.map((e) => e.to)).toEqual(['paid']);
    expect(d!.customerName).toBe('Automated Test');
  });
});
