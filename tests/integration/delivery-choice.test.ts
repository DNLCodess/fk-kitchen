import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@/server/alerts/alerts', () => ({ raiseAlert: async () => {} }));

import { computeTotals } from '@/lib/paystack-fee';
import type { StoreSettings } from '@/server/catalog/types';
import { bookDelivery } from '@/server/delivery/booking';
import { chooseDeliveryOutcome, startTopUp } from '@/server/delivery/customer-choice';
import { MockDeliveryProvider } from '@/server/delivery/mock';
import { applyVerification } from '@/server/payments/confirm';
import { FakePaystackClient } from '@/server/payments/paystack/fake';
import { newTrackingToken } from '@/server/security/tokens';
import { getTrackingView } from '@/server/tracking/tracking';
import { adminClient, deleteTestOrders } from './clients';
import { deliveryOrder, deliverySettings, mockProvider } from './delivery-fixtures';

const db = adminClient();
let settings: StoreSettings;
let fee: number;
const paystack = new FakePaystackClient('http://localhost:3000');
const ctx = () => ({ ip: `test-${randomUUID()}`, paystack, settings });

beforeAll(async () => {
  settings = await deliverySettings();
  fee = (await mockProvider().getQuote({ pickup: { lat: 7.3878, lng: 3.8964 }, dropoff: { lat: 7.4352, lng: 3.9133, address: 'x' }, items: [] })).feeKobo;
});
beforeEach(() => MockDeliveryProvider.reset());
afterAll(deleteTestOrders);

/** A paid delivery order whose booking was held: paid ₦100 less than the company now charges. */
async function held() {
  const paidFee = fee - 10000;
  const orderId = await deliveryOrder({ paidFee, ttlMs: -1000 });
  const { token, hash } = newTrackingToken();
  await db.from('orders').update({ tracking_token_hash: hash }).eq('id', orderId);
  const { data: o } = await db.from('orders').select('public_ref, total_kobo, processing_fee_kobo').eq('id', orderId).single();
  await db.from('payments').insert({ order_id: orderId, reference: `${o!.public_ref}-PAID`, amount_kobo: o!.total_kobo, status: 'success', paid_at: new Date().toISOString() });
  expect(await bookDelivery({ orderId }, { provider: mockProvider(), settings })).toBe('held');
  return { orderId, token, paidFee, total: Number(o!.total_kobo), processing: Number(o!.processing_fee_kobo) };
}
const orderOf = async (id: string) => (await db.from('orders').select('status, fulfillment, attention, quote_id').eq('id', id).single()).data!;
const refundsOf = async (id: string) =>
  (await db.from('refunds').select('amount_kobo, fault, payments!inner(order_id)').eq('payments.order_id', id)).data!.map((r) => ({ amount: Number(r.amount_kobo), fault: r.fault }));

describe('the customer chooses after a delivery price change', () => {
  test('the tracking page shows the choice with the amounts', async () => {
    const { token, paidFee, total, processing } = await held();
    const view = await getTrackingView(token);
    expect(view!.actionRequired).toEqual({ kind: 'delivery_price_changed', fromKobo: paidFee, toKobo: fee, topUpKobo: computeTotals(0, 10000).totalKobo, refundKobo: total - processing, pickupAllowed: true });
    expect(view!.delivery).toMatchObject({ status: 'requested', rider: null });
  });

  test('top-up pays the difference plus Paystack\'s fee and books with the new quote', async () => {
    const { orderId, token } = await held();
    const r = await startTopUp(token, ctx());
    expect(r.ok).toBe(true);
    const { data: pay } = await db.from('payments').select('reference, amount_kobo, kind').eq('order_id', orderId).eq('kind', 'top_up').single();
    expect(Number(pay!.amount_kobo)).toBe(computeTotals(0, 10000).totalKobo);
    const tx = { reference: pay!.reference, status: 'success' as const, amountKobo: Number(pay!.amount_kobo), currency: 'NGN', paidAt: new Date().toISOString(), channel: 'card', feesKobo: 10, raw: {} };
    await applyVerification(tx, 'webhook');
    expect((await orderOf(orderId)).attention).toBeNull();
    const { data: d0 } = await db.from('deliveries').select('id').eq('order_id', orderId).single();
    const { data: jobs } = await db.from('jobs').select('id').eq('dedupe_key', `book_delivery:${orderId}:topup:${d0!.id}`);
    expect(jobs).toHaveLength(1);
    expect(await bookDelivery({ orderId }, { provider: mockProvider(), settings })).toBe('booked');
    const { data: d } = await db.from('deliveries').select('booked_fee_kobo, quoted_fee_kobo, pending_fee_kobo').eq('order_id', orderId).single();
    expect(d).toMatchObject({ booked_fee_kobo: fee, quoted_fee_kobo: fee, pending_fee_kobo: null });
  });

  test('double tap on top-up creates one payment', async () => {
    const { orderId, token } = await held();
    const [a, b] = await Promise.all([startTopUp(token, ctx()), startTopUp(token, ctx())]);
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) expect(b.authorizationUrl).toBe(a.authorizationUrl);
    const { count } = await db.from('payments').select('*', { count: 'exact', head: true }).eq('order_id', orderId).eq('kind', 'top_up');
    expect(count).toBe(1);
  });

  test('switching to pickup refunds the delivery fee and clears the hold', async () => {
    const { orderId, token, paidFee } = await held();
    expect(await chooseDeliveryOutcome(token, 'pickup')).toEqual({ ok: true });
    expect(await orderOf(orderId)).toMatchObject({ fulfillment: 'pickup', attention: null, status: 'paid' });
    expect(await refundsOf(orderId)).toEqual([{ amount: paidFee, fault: 'provider' }]);
    const { data: d } = await db.from('deliveries').select('status').eq('order_id', orderId).single();
    expect(d!.status).toBe('cancelled');
  });

  test('cancel refunds total minus processing fee', async () => {
    const { orderId, token, total, processing } = await held();
    expect(await chooseDeliveryOutcome(token, 'refund')).toEqual({ ok: true });
    expect(await orderOf(orderId)).toMatchObject({ status: 'cancelled', attention: null });
    expect(await refundsOf(orderId)).toEqual([{ amount: total - processing, fault: 'customer' }]);
  });

  test('choices are refused once the hold is gone', async () => {
    const { token } = await held();
    expect(await chooseDeliveryOutcome(token, 'pickup')).toEqual({ ok: true });
    expect(await chooseDeliveryOutcome(token, 'refund')).toEqual({ ok: false, error: 'INVALID_STATE' });
    expect(await startTopUp(token, ctx())).toEqual({ ok: false, error: 'NO_ACTION_REQUIRED' });
  });
});
