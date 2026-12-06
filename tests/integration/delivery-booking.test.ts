import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

const alerts = vi.hoisted(() => [] as unknown[][]);
vi.mock('@/server/alerts/alerts', () => ({ raiseAlert: async (...a: unknown[]) => void alerts.push(a) }));

import { getStoreSettingsFresh } from '@/server/catalog/fresh';
import type { StoreSettings } from '@/server/catalog/types';
import { bookDelivery, bookingKeptFailing } from '@/server/delivery/booking';
import { NoCapacityError } from '@/server/delivery/errors';
import { MockDeliveryProvider } from '@/server/delivery/mock';
import { applyVerification } from '@/server/payments/confirm';
import { runDueJobs } from '@/server/jobs/runner';
import { adminClient, deleteTestOrders, seedOrder } from './clients';

const db = adminClient();
const KITCHEN = { lat: 7.3878, lng: 3.8964 };
const BODIJA = { lat: 7.4352, lng: 3.9133 };
let settings: StoreSettings;
const mock = () => new MockDeliveryProvider({ kitchen: KITCHEN, radiusKm: 10, id: 'test-mock' });
let fee: number; // the mock's price for the Bodija pin

beforeAll(async () => {
  settings = { ...(await getStoreSettingsFresh()), deliveryEnabled: true, kitchenLat: KITCHEN.lat, kitchenLng: KITCHEN.lng, deliveryRadiusKm: 10, prepBufferMin: 15 };
  fee = (await mock().getQuote({ pickup: KITCHEN, dropoff: { ...BODIJA, address: 'x' }, items: [] })).feeKobo;
});
beforeEach(() => {
  alerts.length = 0;
  MockDeliveryProvider.reset();
});
afterAll(deleteTestOrders);

/** A delivery order paying `paidFee` for delivery, on a stored quote at `quoteFee` that expires in `ttlMs`. */
async function deliveryOrder(opts: { paidFee?: number; quoteFee?: number; ttlMs?: number; status?: string } = {}) {
  const paidFee = opts.paidFee ?? fee;
  const { data: q } = await db
    .from('delivery_quotes')
    .insert({ provider: 'test-mock', dropoff_address: '12 Bodija Road', dropoff_lat: BODIJA.lat, dropoff_lng: BODIJA.lng, fee_kobo: opts.quoteFee ?? paidFee, eta_min: 30, expires_at: new Date(Date.now() + (opts.ttlMs ?? 20 * 60_000)).toISOString() })
    .select('id')
    .single();
  return seedOrder({
    status: opts.status ?? 'paid',
    fulfillment: 'delivery',
    delivery_address: '12 Bodija Road',
    delivery_lat: BODIJA.lat,
    delivery_lng: BODIJA.lng,
    delivery_notes: 'Blue gate',
    quote_id: q!.id,
    delivery_fee_kobo: paidFee,
    total_kobo: 90000 + paidFee + 1371,
  });
}
const delivery = async (orderId: string) =>
  (await db.from('deliveries').select('status, provider, provider_ref, booked_fee_kobo, pending_fee_kobo, pickup_at, price_difference_kobo, external_ref').eq('order_id', orderId)).data!;
const order = async (id: string) => (await db.from('orders').select('attention, attention_note, public_ref').eq('id', id).single()).data!;
const book = (orderId: string, provider = mock()) => bookDelivery({ orderId }, { provider, settings });

describe('booking a rider on payment', () => {
  test('paying a delivery order queues one booking', async () => {
    const orderId = await deliveryOrder({ status: 'pending_payment' });
    const reference = `FK-TEST-PAY-${orderId.slice(0, 8)}`;
    const { data: o } = await db.from('orders').select('total_kobo').eq('id', orderId).single();
    await db.from('payments').insert({ order_id: orderId, reference, amount_kobo: o!.total_kobo });
    const tx = { reference, status: 'success' as const, amountKobo: Number(o!.total_kobo), currency: 'NGN', paidAt: new Date().toISOString(), channel: 'card', feesKobo: 100, raw: {} };
    expect((await applyVerification(tx, 'webhook')).outcome).toBe('paid');
    await applyVerification(tx, 'verify'); // a second confirmation queues nothing new
    const { data: jobs } = await db.from('jobs').select('type, payload').eq('dedupe_key', `book_delivery:${orderId}`);
    expect(jobs).toEqual([{ type: 'book_delivery', payload: { orderId } }]);
  });

  test('a valid quote books with the paid fee and pickup at now + buffer', async () => {
    const orderId = await deliveryOrder();
    const before = Date.now();
    expect(await book(orderId)).toBe('booked');
    const [d] = await delivery(orderId);
    expect(d).toMatchObject({ status: 'booked', provider: 'test-mock', booked_fee_kobo: fee, pending_fee_kobo: null, external_ref: (await order(orderId)).public_ref });
    const pickup = new Date(d.pickup_at!).getTime();
    expect(pickup - before).toBeGreaterThanOrEqual(15 * 60_000 - 1000);
    expect(pickup - before).toBeLessThan(16 * 60_000);
  });

  test('a retried booking after a timeout books once', async () => {
    const orderId = await deliveryOrder();
    const p = mock();
    p.script({ book: 'timeout' });
    await expect(book(orderId, p)).rejects.toThrow(/timed out/);
    expect(await book(orderId, mock())).toBe('booked');
    expect(MockDeliveryProvider.rides()).toHaveLength(1);
    expect(await delivery(orderId)).toHaveLength(1);
    expect(await book(orderId, mock())).toBe('skipped'); // already booked
  });

  test('a higher price at booking holds the booking and asks the customer', async () => {
    // Paid ₦100 less than the company now charges; the quote has expired (E51).
    const orderId = await deliveryOrder({ paidFee: fee - 10000, ttlMs: -1000 });
    expect(await book(orderId)).toBe('held');
    const [d] = await delivery(orderId);
    expect(d).toMatchObject({ status: 'requested', pending_fee_kobo: fee, provider_ref: null });
    expect(MockDeliveryProvider.rides()).toHaveLength(0); // the kitchen never books at the higher fee
    expect(await order(orderId)).toMatchObject({ attention: 'delivery_price_changed' });
    expect(alerts[0][0]).toBe('delivery_price_changed');
  });

  test('a price rise reported by the company at booking is held too', async () => {
    const orderId = await deliveryOrder();
    const p = mock();
    p.script({ book: { feeKobo: fee + 20000 } });
    expect(await book(orderId, p)).toBe('held');
    expect((await delivery(orderId))[0].pending_fee_kobo).toBe(fee + 20000);
  });

  test('a lower price at booking books and logs the difference', async () => {
    const orderId = await deliveryOrder({ paidFee: fee + 10000, ttlMs: -1000 });
    expect(await book(orderId)).toBe('booked');
    expect((await delivery(orderId))[0]).toMatchObject({ booked_fee_kobo: fee, price_difference_kobo: 10000 });
  });

  test('no capacity flags delivery_booking_failed without retrying', async () => {
    const orderId = await deliveryOrder();
    const p = mock();
    p.script({ book: new NoCapacityError('No riders nearby') });
    expect(await book(orderId, p)).toBe('failed');
    expect(await order(orderId)).toMatchObject({ attention: 'delivery_booking_failed', attention_note: 'No riders nearby' });
    expect(alerts[0][0]).toBe('delivery_booking_failed');
  });

  test('pickup orders are skipped', async () => {
    const orderId = await seedOrder({ status: 'paid' });
    expect(await book(orderId)).toBe('skipped');
  });

  test('a dead booking job flags the order', async () => {
    const orderId = await deliveryOrder();
    await bookingKeptFailing({ orderId }, 'RetryableError: timed out');
    expect(await order(orderId)).toMatchObject({ attention: 'delivery_booking_failed' });
  });

  test('the runner calls a job type\'s dead hook when retries run out', async () => {
    const dead = vi.fn(async () => {});
    await db.from('jobs').insert({ type: 'test_dead_hook', payload: { orderId: 'x' }, max_attempts: 1, env: 'local', dedupe_key: `test_dead_hook:${Date.now()}` });
    await runDueJobs({ handlers: { test_dead_hook: async () => { throw new Error('boom'); } }, onDead: { test_dead_hook: dead }, budgetMs: 3000 });
    expect(dead).toHaveBeenCalledWith({ orderId: 'x' }, expect.stringContaining('boom'));
    await db.from('jobs').delete().eq('type', 'test_dead_hook');
  });
});
