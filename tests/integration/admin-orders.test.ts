import { afterAll, describe, expect, test } from 'vitest';
import { advanceOrder, cancelOrder, loadBoard, loadOrderDetail, refundOrder, resolveAttention } from '@/server/admin/orders';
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

  test('cancelOrder with kitchen fault cancels and queues one full refund', async () => {
    const id = await order('paid');
    await db.from('payments').insert({ order_id: id, reference: `ref-${id}`, amount_kobo: 91371, status: 'success' });
    const r = await cancelOrder({ orderId: id, expectedVersion: 1, fault: 'kitchen', amountKobo: 91371, reason: 'We ran out', ownerId: 'o1' });
    expect(r).toEqual({ ok: true });
    expect((await db.from('orders').select('status').eq('id', id).single()).data!.status).toBe('cancelled');
    const { data: refunds } = await db.from('refunds').select('amount_kobo, fault, status, payments!inner(order_id)').eq('payments.order_id', id);
    expect(refunds!.map((x) => [x.amount_kobo, x.fault, x.status])).toEqual([[91371, 'kitchen', 'pending']]);
    await db.from('jobs').delete().like('dedupe_key', 'refund:%').eq('env', 'local');
  });

  test('cancelOrder on a stale version is a CONFLICT and refunds nothing', async () => {
    const id = await order('paid');
    await db.from('payments').insert({ order_id: id, reference: `ref-${id}`, amount_kobo: 91371, status: 'success' });
    expect(await cancelOrder({ orderId: id, expectedVersion: 0, fault: 'kitchen', amountKobo: 91371, reason: 'x', ownerId: 'o1' })).toEqual({ ok: false, error: 'CONFLICT' });
    const { count } = await db.from('refunds').select('*, payments!inner(order_id)', { count: 'exact', head: true }).eq('payments.order_id', id);
    expect(count).toBe(0);
  });

  test('money problems reach the attention list whatever the order status', async () => {
    const mismatch = await order('expired');
    await db.from('orders').update({ attention: 'amount_mismatch', attention_note: 'wrong amount' }).eq('id', mismatch);
    const refundFailed = await order('paid');
    await db.rpc('transition_order', { p_order_id: refundFailed, p_from: 'paid', p_to: 'cancelled', p_expected_version: 1, p_actor: 'test' });
    await db.from('orders').update({ attention: 'refund_failed' }).eq('id', refundFailed);
    const { attention } = await loadBoard();
    const ids = attention.map((o) => o.id);
    expect(ids).toContain(mismatch);
    expect(ids).toContain(refundFailed);
  });

  test('a refund that cannot succeed leaves the order uncancelled', async () => {
    const id = await order('paid'); // no successful payment → NOT_PAID
    expect(await cancelOrder({ orderId: id, expectedVersion: 1, fault: 'kitchen', amountKobo: 1000, reason: 'x', ownerId: 'o1' })).toEqual({ ok: false, error: 'NOT_PAID' });
    expect((await db.from('orders').select('status').eq('id', id).single()).data!.status).toBe('paid');
  });

  test('a cancelled order can be refunded on its own afterwards', async () => {
    const id = await order('paid');
    await db.from('payments').insert({ order_id: id, reference: `ref-${id}`, amount_kobo: 91371, status: 'success' });
    expect(await cancelOrder({ orderId: id, expectedVersion: 1, fault: 'kitchen', amountKobo: 0, reason: 'x', ownerId: 'o1' })).toEqual({ ok: true });
    expect(await refundOrder({ orderId: id, fault: 'kitchen', amountKobo: 91371, reason: 'refund later', ownerId: 'o1' })).toMatchObject({ ok: true });
    await db.from('jobs').delete().like('dedupe_key', 'refund:%').eq('env', 'local');
  });

  test('an invalid fault is rejected before anything changes', async () => {
    const id = await order('paid');
    expect(await cancelOrder({ orderId: id, expectedVersion: 1, fault: 'whoever' as never, amountKobo: 0, reason: 'x', ownerId: 'o1' })).toEqual({ ok: false, error: 'INVALID' });
    expect((await db.from('orders').select('status').eq('id', id).single()).data!.status).toBe('paid');
  });
});
