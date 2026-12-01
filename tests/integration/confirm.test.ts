import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { computeTotals } from '@/lib/paystack-fee';
import { checkout } from '@/server/checkout/checkout';
import { applyVerification } from '@/server/payments/confirm';
import type { VerifiedTransaction } from '@/server/payments/paystack/types';
import { adminClient, deleteTestOrders, testPhone } from './clients';

afterAll(deleteTestOrders);
const db = adminClient();
let item: { id: string; price: number };
let n = 40;

beforeAll(async () => {
  const { data } = await db.from('menu_items').select('id, price_kobo').eq('is_available', true).order('sort_order').limit(1).single();
  item = { id: data!.id, price: Number(data!.price_kobo) };
});

/** A real pending order created through checkout (fake Paystack); returns its id and payment. */
async function pendingOrder(phone = testPhone(++n)) {
  const r = await checkout(
    {
      idempotencyKey: randomUUID(),
      items: [{ id: item.id, qty: 1 }],
      customer: { name: 'Automated Test', phone },
      fulfillment: 'pickup',
      expectedTotalKobo: computeTotals(item.price, 0).totalKobo,
    },
    { ip: `test-${randomUUID()}`, now: new Date('2026-12-01T10:00:00Z') },
  );
  if (!r.ok) throw new Error(`checkout failed: ${JSON.stringify(r)}`);
  const { data: o } = await db.from('orders').select('id').eq('public_ref', r.orderRef).single();
  const { data: p } = await db.from('payments').select('reference, amount_kobo').eq('order_id', o!.id).single();
  return { orderId: o!.id, reference: p!.reference, amount: Number(p!.amount_kobo), phone };
}
const tx = (reference: string, amountKobo: number, status: VerifiedTransaction['status'] = 'success', currency = 'NGN'): VerifiedTransaction => ({
  reference, status, amountKobo, currency, paidAt: new Date().toISOString(), channel: 'card', feesKobo: 100, raw: { test: true },
});
const order = async (id: string) => (await db.from('orders').select('status, attention, attention_note, paid_at').eq('id', id).single()).data!;
const events = async (id: string) => (await db.from('order_events').select('to_status, actor').eq('order_id', id).eq('to_status', 'paid')).data!;

describe('applyVerification', () => {
  test('success marks paid with one event and payment success', async () => {
    const o = await pendingOrder();
    expect(await applyVerification(tx(o.reference, o.amount), 'webhook')).toEqual({ outcome: 'paid' });
    expect(await order(o.orderId)).toMatchObject({ status: 'paid', attention: null });
    expect(await events(o.orderId)).toEqual([{ to_status: 'paid', actor: 'paystack:webhook' }]);
    const { data: p } = await db.from('payments').select('status, verified_via, channel, fee_kobo, paid_at').eq('reference', o.reference).single();
    expect(p).toMatchObject({ status: 'success', verified_via: 'webhook', channel: 'card', fee_kobo: 100 });
    expect(p!.paid_at).not.toBeNull();
  });

  test('success after expiry marks paid with late_payment', async () => {
    const o = await pendingOrder();
    await db.rpc('transition_order', { p_order_id: o.orderId, p_from: 'pending_payment', p_to: 'expired', p_expected_version: 0, p_actor: 'test' });
    expect(await applyVerification(tx(o.reference, o.amount), 'reconcile')).toEqual({ outcome: 'late_paid' });
    expect(await order(o.orderId)).toMatchObject({ status: 'paid', attention: 'late_payment' });
  });

  test('amount mismatch flags attention and stays pending', async () => {
    const o = await pendingOrder();
    expect(await applyVerification(tx(o.reference, o.amount - 100), 'webhook')).toEqual({ outcome: 'mismatch' });
    const after = await order(o.orderId);
    expect(after).toMatchObject({ status: 'pending_payment', attention: 'amount_mismatch' });
    expect(after.attention_note).toContain(String(o.amount));
    // The owner is emailed once, however many times Paystack's answer arrives (NFR-O1).
    await applyVerification(tx(o.reference, o.amount - 100), 'reconcile');
    const { data: alerts } = await db.from('jobs').select('type').eq('dedupe_key', `alert:amount_mismatch:${o.orderId}`);
    expect(alerts).toEqual([{ type: 'send_alert' }]);
    await db.from('jobs').delete().eq('dedupe_key', `alert:amount_mismatch:${o.orderId}`);
  });

  test('wrong currency is a mismatch too', async () => {
    const o = await pendingOrder();
    expect(await applyVerification(tx(o.reference, o.amount, 'success', 'USD'), 'webhook')).toEqual({ outcome: 'mismatch' });
  });

  test('ongoing sets payment pending, order unchanged', async () => {
    const o = await pendingOrder();
    expect(await applyVerification(tx(o.reference, o.amount, 'ongoing'), 'verify')).toEqual({ outcome: 'pending' });
    expect((await order(o.orderId)).status).toBe('pending_payment');
    const { data: p } = await db.from('payments').select('status').eq('reference', o.reference).single();
    expect(p!.status).toBe('pending');
  });

  test('abandoned is reported as failed and leaves the order to expire', async () => {
    const o = await pendingOrder();
    expect(await applyVerification(tx(o.reference, o.amount, 'abandoned'), 'reconcile')).toEqual({ outcome: 'failed' });
    expect((await order(o.orderId)).status).toBe('pending_payment');
  });

  test('unknown reference', async () => {
    expect(await applyVerification(tx(`nope-${randomUUID()}`, 100), 'webhook')).toEqual({ outcome: 'unknown_reference' });
  });

  test('concurrent confirmations produce one paid event', async () => {
    const o = await pendingOrder();
    const results = await Promise.all([0, 1, 2].map(() => applyVerification(tx(o.reference, o.amount), 'webhook')));
    expect(results.filter((r) => r.outcome === 'paid')).toHaveLength(1);
    expect(results.filter((r) => r.outcome === 'already_paid')).toHaveLength(2);
    expect(await events(o.orderId)).toHaveLength(1);
  });

  test('confirmation ignores store hours (never reads store_settings)', async () => {
    const o = await pendingOrder();
    const spyDb = adminClient();
    const from = vi.spyOn(spyDb, 'from');
    await applyVerification(tx(o.reference, o.amount), 'webhook', spyDb);
    expect(from.mock.calls.map((c) => c[0])).not.toContain('store_settings');
    expect((await order(o.orderId)).status).toBe('paid');
  });

  test('second paid order with same phone and cart within 60 min gets possible_duplicate', async () => {
    const phone = testPhone(++n);
    const a = await pendingOrder(phone);
    const b = await pendingOrder(phone);
    await applyVerification(tx(a.reference, a.amount), 'webhook');
    await applyVerification(tx(b.reference, b.amount), 'webhook');
    expect((await order(a.orderId)).attention).toBeNull();
    expect(await order(b.orderId)).toMatchObject({ status: 'paid', attention: 'possible_duplicate' });
  }, 20_000);
});
