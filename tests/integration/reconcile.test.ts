import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { computeTotals } from '@/lib/paystack-fee';
import { checkout } from '@/server/checkout/checkout';
import { expireOrders, reconcilePayments } from '@/server/payments/reconcile';
import { adminClient, deleteTestOrders, testPhone } from './clients';

afterAll(deleteTestOrders);
const db = adminClient();
const SLOW = 20_000;
let item: { id: string; price: number };
let n = 70;

beforeAll(async () => {
  const { data } = await db.from('menu_items').select('id, price_kobo').eq('is_available', true).order('sort_order').limit(1).single();
  item = { id: data!.id, price: Number(data!.price_kobo) };
});

/** A pending order (fake Paystack), backdated by `ageMin`, with an optional fake outcome and payment status. */
async function order(ageMin: number, opts: { outcome?: 'success' | 'pending'; paymentStatus?: 'pending'; expiresInMin?: number } = {}) {
  const r = await checkout(
    { idempotencyKey: randomUUID(), items: [{ id: item.id, qty: 1 }], customer: { name: 'Automated Test', phone: testPhone(++n) }, fulfillment: 'pickup', expectedTotalKobo: computeTotals(item.price, 0).totalKobo },
    { ip: `test-${randomUUID()}`, now: new Date('2026-12-01T10:00:00Z') },
  );
  if (!r.ok) throw new Error(JSON.stringify(r));
  const { data: o } = await db.from('orders').select('id, payments(id)').eq('public_ref', r.orderRef).single();
  const created = new Date(Date.now() - ageMin * 60_000);
  const expires = new Date(created.getTime() + (opts.expiresInMin ?? 30) * 60_000);
  await db.from('orders').update({ created_at: created.toISOString(), expires_at: expires.toISOString() }).eq('id', o!.id);
  const { data: pay } = await db.from('payments').select('raw').eq('id', o!.payments[0].id).single();
  const raw = { ...((pay!.raw as object | null) ?? {}), ...(opts.outcome ? { fake_outcome: opts.outcome } : {}) };
  await db
    .from('payments')
    .update({ raw, ...(opts.paymentStatus ? { status: opts.paymentStatus, last_verified_at: new Date(Date.now() - 120_000).toISOString() } : {}) })
    .eq('id', o!.payments[0].id);
  return o!.id;
}
const statusOf = async (id: string) => (await db.from('orders').select('status').eq('id', id).single()).data!.status;

describe('reconciliation and expiry', () => {
  test('reconcile marks paid an order whose customer never returned', async () => {
    const id = await order(3, { outcome: 'success' });
    await reconcilePayments();
    expect(await statusOf(id)).toBe('paid');
  }, SLOW);

  test('a 1-minute-old order is not checked yet', async () => {
    const id = await order(1, { outcome: 'success' });
    await reconcilePayments();
    expect(await statusOf(id)).toBe('pending_payment');
  }, SLOW);

  test('pending payment is not expired before 90 min', async () => {
    const id = await order(40, { paymentStatus: 'pending', outcome: 'pending' });
    await expireOrders();
    expect(await statusOf(id)).toBe('pending_payment');
  }, SLOW);

  test('unpaid order expires after expires_at', async () => {
    const id = await order(31);
    await expireOrders();
    expect(await statusOf(id)).toBe('expired');
    const { data: ev } = await db.from('order_events').select('actor').eq('order_id', id).eq('to_status', 'expired');
    expect(ev).toEqual([{ actor: 'system:expire' }]);
  }, SLOW);

  test('pending order expires after the 90-minute grace', async () => {
    const id = await order(91, { paymentStatus: 'pending', outcome: 'pending' });
    await expireOrders();
    expect(await statusOf(id)).toBe('expired');
  }, SLOW);

  test('a payment that confirms after expiry still ends up paid (late)', async () => {
    const id = await order(31, { outcome: 'success' });
    await expireOrders();
    await reconcilePayments();
    const { data } = await db.from('orders').select('status, attention').eq('id', id).single();
    expect(data).toEqual({ status: 'paid', attention: 'late_payment' });
  }, SLOW);

  test('paging: every due order is processed even when the batch is smaller than the backlog', async () => {
    const a = await order(3, { outcome: 'success' });
    const b = await order(3, { outcome: 'success' });
    await reconcilePayments(new Date(), { batch: 1 });
    expect([await statusOf(a), await statusOf(b)]).toEqual(['paid', 'paid']);
  }, 30_000);

  test('paging: in-grace pending orders do not block others from expiring', async () => {
    const held = await order(40, { paymentStatus: 'pending', outcome: 'pending' });
    const unpaid = await order(31);
    await expireOrders(new Date(), { batch: 1 });
    expect([await statusOf(held), await statusOf(unpaid)]).toEqual(['pending_payment', 'expired']);
  }, 30_000);

  test('a local run never verifies or expires production orders', async () => {
    const id = await order(31, { outcome: 'success' });
    await db.from('orders').update({ env: 'production' }).eq('id', id);
    await reconcilePayments();
    await expireOrders();
    expect(await statusOf(id)).toBe('pending_payment');
  }, SLOW);

  test('checkout tags orders with this environment', async () => {
    const id = await order(0);
    const { data } = await db.from('orders').select('env').eq('id', id).single();
    expect(data!.env).toBe('local');
  }, SLOW);
});
