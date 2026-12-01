import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

const alerts = vi.hoisted(() => [] as unknown[][]);
vi.mock('@/server/alerts/alerts', () => ({ raiseAlert: async (...a: unknown[]) => void alerts.push(a) }));

import { computeTotals } from '@/lib/paystack-fee';
import { ownerSwitchToPickup, redeliver } from '@/server/admin/delivery';
import { cancelOrder } from '@/server/admin/orders';
import type { StoreSettings } from '@/server/catalog/types';
import { bookDelivery } from '@/server/delivery/booking';
import { chooseDeliveryOutcome, startTopUp } from '@/server/delivery/customer-choice';
import { MockDeliveryProvider } from '@/server/delivery/mock';
import type { DeliveryProvider } from '@/server/delivery/types';
import { applyDeliveryUpdate } from '@/server/delivery/updates';
import { applyVerification } from '@/server/payments/confirm';
import { FakePaystackClient, setFakeFields } from '@/server/payments/paystack/fake';
import { reconcileTopUps } from '@/server/payments/reconcile';
import { newTrackingToken } from '@/server/security/tokens';
import { getTrackingView } from '@/server/tracking/tracking';
import { adminClient, deleteTestOrders } from './clients';
import { deliveryOrder, deliverySettings, mockProvider } from './delivery-fixtures';

const db = adminClient();
const OWNER = '00000000-0000-4000-8000-000000000001';
const paystack = new FakePaystackClient('http://localhost:3000');
let settings: StoreSettings;
let fee: number;

beforeAll(async () => {
  settings = await deliverySettings();
  fee = (await mockProvider().getQuote({ pickup: { lat: 7.3878, lng: 3.8964 }, dropoff: { lat: 7.4352, lng: 3.9133, address: 'x' }, items: [] })).feeKobo;
});
beforeEach(() => {
  alerts.length = 0;
  MockDeliveryProvider.reset();
});
afterAll(deleteTestOrders);

/** Delegate to the mock, with overrides (a slow or forgetful company). */
function wrap(over: Partial<DeliveryProvider>): DeliveryProvider {
  const p = mockProvider();
  return {
    id: p.id,
    capabilities: p.capabilities,
    getQuote: (i) => p.getQuote(i),
    book: (i) => p.book(i),
    findBooking: (r) => p.findBooking(r),
    cancel: (r) => p.cancel(r),
    getStatus: (r) => p.getStatus(r),
    parseWebhook: (r) => p.parseWebhook(r),
    ...over,
  };
}
const deps = () => ({ settings, providerFor: () => mockProvider() });

/** A paid delivery order (payment recorded) with a tracking token. */
async function paid(opts: { paidFee?: number; ttlMs?: number; status?: string } = {}) {
  const orderId = await deliveryOrder({ paidFee: opts.paidFee ?? fee, ttlMs: opts.ttlMs, status: opts.status ?? 'preparing' });
  const { token, hash } = newTrackingToken();
  await db.from('orders').update({ tracking_token_hash: hash }).eq('id', orderId);
  const { data: o } = await db.from('orders').select('public_ref, total_kobo, version').eq('id', orderId).single();
  await db.from('payments').insert({ order_id: orderId, reference: `${o!.public_ref}-PAID`, amount_kobo: o!.total_kobo, status: 'success', paid_at: new Date().toISOString() });
  return { orderId, token, ref: o!.public_ref, total: Number(o!.total_kobo), version: o!.version };
}
/** Held for a ₦100 rise, then the customer tops up. Returns the top-up payment. */
async function toppedUp() {
  const o = await paid({ paidFee: fee - 10000, ttlMs: -1000 });
  expect(await bookDelivery({ orderId: o.orderId }, { provider: mockProvider(), settings })).toBe('held');
  expect((await startTopUp(o.token, { ip: `test-${randomUUID()}`, paystack })).ok).toBe(true);
  const { data: pay } = await db.from('payments').select('id, reference, amount_kobo').eq('order_id', o.orderId).eq('kind', 'top_up').single();
  return { ...o, topUp: pay! };
}
const success = (reference: string, amountKobo: number) => ({ reference, status: 'success' as const, amountKobo, currency: 'NGN', paidAt: new Date().toISOString(), channel: 'card', feesKobo: 10, raw: {} });
const refundsOf = async (orderId: string) =>
  (await db.from('refunds').select('amount_kobo, fault, payments!inner(order_id, kind)').eq('payments.order_id', orderId)).data!.map((r) => ({
    amount: Number(r.amount_kobo),
    kind: (r.payments as unknown as { kind: string }).kind,
  }));
const orderOf = async (id: string) => (await db.from('orders').select('status, fulfillment, attention').eq('id', id).single()).data!;

describe('final review fixes (phase 4)', () => {
  test('I1: a kitchen cancel after a booking timed out cancels the booking the company made', async () => {
    const o = await paid();
    const p = mockProvider();
    p.script({ book: 'timeout' });
    await expect(bookDelivery({ orderId: o.orderId }, { provider: p, settings })).rejects.toThrow(/timed out/);
    expect(await cancelOrder({ orderId: o.orderId, expectedVersion: o.version, fault: 'kitchen', amountKobo: o.total, reason: 'Ran out', ownerId: OWNER }, deps())).toEqual({ ok: true });
    expect(MockDeliveryProvider.rides()[0]).toMatchObject({ status: 'cancelled', cancels: 1 });
  });

  test('I1: a booking that completes after the delivery was cancelled is cancelled with the company', async () => {
    const o = await paid();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const inner = mockProvider();
    const slow = wrap({ book: async (i) => { await gate; return inner.book(i); } });
    const run = bookDelivery({ orderId: o.orderId }, { provider: slow, settings });
    await new Promise((r) => setTimeout(r, 1500)); // the booking is in flight
    expect(await ownerSwitchToPickup(o.orderId, OWNER, deps())).toEqual({ ok: true });
    release();
    expect(await run).toBe('skipped');
    expect(MockDeliveryProvider.rides()[0]).toMatchObject({ status: 'cancelled' });
    const { data: d } = await db.from('deliveries').select('status').eq('order_id', o.orderId);
    expect(d!.map((x) => x.status)).toEqual(['cancelled']);
  });

  test('I2: a booking the company already holds above the paid fee is held, and cancelled if the customer picks pickup', async () => {
    const o = await paid();
    const p = mockProvider();
    // The company already has this order booked, at ₦200 more than the customer paid.
    await p.book({ quote: { feeKobo: fee + 20000, etaMin: 30, expiresAt: new Date(Date.now() + 60_000) }, orderRef: o.ref, sender: { name: 'K', phone: '+2349059445993' }, recipient: { name: 'C', phone: '+2348000000000' } });
    expect(await bookDelivery({ orderId: o.orderId }, { provider: p, settings })).toBe('held');
    const { data: d } = await db.from('deliveries').select('provider_ref, pending_fee_kobo').eq('order_id', o.orderId).single();
    expect(d!.pending_fee_kobo).toBe(fee + 20000);
    expect(d!.provider_ref).toBe(MockDeliveryProvider.rides()[0].providerRef);
    expect(await chooseDeliveryOutcome(o.token, 'pickup', { settings, providerFor: () => mockProvider() })).toEqual({ ok: true });
    expect(MockDeliveryProvider.rides()[0]).toMatchObject({ status: 'cancelled', cancels: 1 });
  });

  test('I3+I4: after a top-up, a re-booking keeps the agreed fee and a second top-up books again', async () => {
    const o = await toppedUp();
    await applyVerification(success(o.topUp.reference, Number(o.topUp.amount_kobo)), 'webhook');
    expect(await bookDelivery({ orderId: o.orderId }, { provider: mockProvider(), settings })).toBe('booked');
    const first = (await db.from('deliveries').select('provider_ref').eq('order_id', o.orderId).eq('status', 'booked').single()).data!.provider_ref!;
    // The rider cancels: the automatic re-booking must not ask the customer to pay again (I4).
    MockDeliveryProvider.setStatus(first, 'cancelled');
    await applyDeliveryUpdate({ providerRef: first, status: 'cancelled', at: new Date(), raw: {} }, { settings });
    expect(await bookDelivery({ orderId: o.orderId }, { provider: mockProvider(), settings })).toBe('booked');
    const { data: rows } = await db.from('deliveries').select('quoted_fee_kobo, status').eq('order_id', o.orderId).order('created_at');
    expect(rows!.map((r) => r.quoted_fee_kobo)).toEqual([fee, fee]);

    // Drop-off fails; re-delivery; a second top-up must queue its own booking (I3).
    const second = (await db.from('deliveries').select('id, provider_ref').eq('order_id', o.orderId).eq('status', 'booked').single()).data!;
    await db.from('deliveries').update({ status: 'failed', status_rank: 4 }).eq('id', second.id);
    await db.from('orders').update({ status: 'ready', attention: 'delivery_failed' }).eq('id', o.orderId);
    expect(await redeliver(o.orderId, OWNER, { settings, provider: mockProvider() })).toEqual({ ok: true });
    expect((await startTopUp(o.token, { ip: `test-${randomUUID()}`, paystack })).ok).toBe(true);
    const { data: pays } = await db.from('payments').select('reference, amount_kobo, status').eq('order_id', o.orderId).eq('kind', 'top_up').neq('status', 'success');
    await applyVerification(success(pays![0].reference, Number(pays![0].amount_kobo)), 'webhook');
    const { data: held } = await db.from('deliveries').select('id').eq('order_id', o.orderId).eq('status', 'requested').single();
    const { data: jobs } = await db.from('jobs').select('id').eq('dedupe_key', `book_delivery:${o.orderId}:topup:${held!.id}`);
    expect(jobs).toHaveLength(1);
  }, 60_000); // many steps against the live database

  test('I5: cancelling after a top-up refunds the top-up too', async () => {
    const o = await toppedUp();
    await applyVerification(success(o.topUp.reference, Number(o.topUp.amount_kobo)), 'webhook');
    const { data: v } = await db.from('orders').select('version').eq('id', o.orderId).single();
    expect(await cancelOrder({ orderId: o.orderId, expectedVersion: v!.version, fault: 'kitchen', amountKobo: o.total, reason: 'Ran out', ownerId: OWNER }, deps())).toEqual({ ok: true });
    expect((await refundsOf(o.orderId)).sort((a, b) => a.kind.localeCompare(b.kind))).toEqual([
      { amount: o.total, kind: 'order' },
      { amount: Number(o.topUp.amount_kobo), kind: 'top_up' },
    ]);
  });

  test('I5: a top-up that lands after pickup was chosen is refunded automatically', async () => {
    const o = await toppedUp();
    expect(await chooseDeliveryOutcome(o.token, 'pickup', { settings, providerFor: () => mockProvider() })).toEqual({ ok: true });
    await applyVerification(success(o.topUp.reference, Number(o.topUp.amount_kobo)), 'webhook');
    await applyVerification(success(o.topUp.reference, Number(o.topUp.amount_kobo)), 'verify'); // confirmed twice: refunded once
    expect((await refundsOf(o.orderId)).filter((r) => r.kind === 'top_up')).toEqual([{ amount: Number(o.topUp.amount_kobo), kind: 'top_up' }]);
  });

  test('security: a top-up paid for an older hold never releases a newer, higher hold', async () => {
    const o = await toppedUp(); // a top-up link for the first hold, not yet paid
    // A newer hold on the same delivery at a higher price (e.g. the company re-priced again).
    const { data: d } = await db.from('deliveries').select('id, pending_fee_kobo').eq('order_id', o.orderId).single();
    await db.from('deliveries').update({ pending_fee_kobo: d!.pending_fee_kobo! + 50000 }).eq('id', d!.id);
    // The customer now pays the old, smaller link.
    await applyVerification(success(o.topUp.reference, Number(o.topUp.amount_kobo)), 'webhook');
    const { data: after } = await db.from('deliveries').select('pending_fee_kobo').eq('id', d!.id).single();
    expect(after!.pending_fee_kobo).toBe(d!.pending_fee_kobo! + 50000); // still held
    expect((await orderOf(o.orderId)).attention).toBe('delivery_price_changed');
    expect((await refundsOf(o.orderId)).filter((r) => r.kind === 'top_up')).toEqual([{ amount: Number(o.topUp.amount_kobo), kind: 'top_up' }]);
  });

  test('I6: a paid top-up is confirmed by reconciliation when the webhook is lost', async () => {
    const o = await toppedUp();
    await setFakeFields(o.topUp.reference, { fake_outcome: 'success' });
    await db.from('payments').update({ created_at: new Date(Date.now() - 3 * 60_000).toISOString() }).eq('id', o.topUp.id);
    await reconcileTopUps(new Date(), { paystack, orderIds: [o.orderId] });
    expect((await orderOf(o.orderId)).attention).toBeNull();
    const { data: d } = await db.from('deliveries').select('pending_fee_kobo, quoted_fee_kobo').eq('order_id', o.orderId).single();
    expect(d).toEqual({ pending_fee_kobo: null, quoted_fee_kobo: fee });
  });

  test('I7: pickup is not offered or accepted on a re-delivery once the food has left', async () => {
    const o = await paid({ status: 'ready' });
    expect(await bookDelivery({ orderId: o.orderId }, { provider: mockProvider(), settings })).toBe('booked');
    await db.from('deliveries').update({ status: 'failed', status_rank: 4 }).eq('order_id', o.orderId);
    await db.from('orders').update({ status: 'out_for_delivery', attention: 'delivery_failed' }).eq('id', o.orderId);
    expect(await redeliver(o.orderId, OWNER, { settings, provider: mockProvider() })).toEqual({ ok: true });
    expect((await getTrackingView(o.token))!.actionRequired).toMatchObject({ kind: 'redelivery', pickupAllowed: false });
    expect(await chooseDeliveryOutcome(o.token, 'pickup')).toEqual({ ok: false, error: 'INVALID_STATE' });
  });

  test('I8: a failed company cancel during switch-to-pickup stays flagged and alerts the owner', async () => {
    const o = await paid();
    expect(await bookDelivery({ orderId: o.orderId }, { provider: mockProvider(), settings })).toBe('booked');
    const stubborn = wrap({ cancel: async () => { throw new Error('company API down'); } });
    expect(await ownerSwitchToPickup(o.orderId, OWNER, { settings, providerFor: () => stubborn })).toEqual({ ok: true });
    expect(await orderOf(o.orderId)).toMatchObject({ fulfillment: 'pickup', attention: 'delivery_failed' });
    expect(alerts.map((a) => a[0])).toContain('delivery_failed');
  });

  test('I10: two booking runs at once book one rider', async () => {
    const o = await paid();
    let books = 0;
    // A company with no idempotency on our reference and no lookup: only our lease can stop a double booking.
    const forgetful = wrap({
      findBooking: async () => null,
      book: async (i) => {
        books += 1;
        await new Promise((r) => setTimeout(r, 1000));
        return { providerRef: `ride_${books}_${i.orderRef}`, bookedFeeKobo: i.quote.feeKobo };
      },
    });
    const results = await Promise.allSettled([
      bookDelivery({ orderId: o.orderId }, { provider: forgetful, settings }),
      bookDelivery({ orderId: o.orderId }, { provider: forgetful, settings }),
    ]);
    expect(books).toBe(1);
    expect(results.filter((r) => r.status === 'fulfilled' && r.value === 'booked')).toHaveLength(1);
  });
});

// keep computeTotals referenced for readers checking top-up amounts
void computeTotals;
