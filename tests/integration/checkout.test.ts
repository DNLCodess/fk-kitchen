import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { computeTotals } from '@/lib/paystack-fee';
import { getStoreSettingsFresh } from '@/server/catalog/fresh';
import type { StoreSettings } from '@/server/catalog/types';
import { checkout, previewCheckout } from '@/server/checkout/checkout';
import { MockDeliveryProvider } from '@/server/delivery/mock';
import { quoteDelivery } from '@/server/delivery/quote';
import { FakePaystackClient } from '@/server/payments/paystack/fake';
import { getTrackingView } from '@/server/tracking/tracking';
import { PaystackUnavailableError, type PaystackClient } from '@/server/payments/paystack/types';
import { adminClient, deleteTestOrders, testPhone } from './clients';

afterAll(deleteTestOrders);

const db = adminClient();
/** 11:00 Lagos on a weekday: always within opening hours. */
const OPEN = new Date('2026-12-01T10:00:00Z');
const CLOSED = new Date('2026-12-01T19:00:00Z');
let item: { id: string; price: number };
let n = 0;

beforeAll(async () => {
  const { data } = await db.from('menu_items').select('id, price_kobo').eq('is_available', true).order('sort_order').limit(1).single();
  item = { id: data!.id, price: Number(data!.price_kobo) };
  // Open all day in memory, so these run on the real clock (quotes expire in real time).
  deliverySettings = { ...(await getStoreSettingsFresh()), acceptingOrders: true, openTime: '00:00', closeTime: '23:59', deliveryEnabled: true, kitchenLat: KITCHEN.lat, kitchenLng: KITCHEN.lng, deliveryRadiusKm: 10 };
});

function input(over: Record<string, unknown> = {}) {
  n += 1;
  const expected = computeTotals(item.price * 2, 0).totalKobo;
  return {
    idempotencyKey: randomUUID(),
    items: [{ id: item.id, qty: 2 }],
    customer: { name: 'Automated Test', phone: testPhone(n) },
    fulfillment: 'pickup',
    expectedTotalKobo: expected,
    ...over,
  };
}
const ctx = (over: Partial<{ now: Date; paystack: PaystackClient }> = {}) => ({ ip: `test-${randomUUID()}`, now: OPEN, ...over });

// Delivery runs on in-memory settings (delivery on, a kitchen pin) and the mock company under a
// test id: the live settings row is never written.
const KITCHEN = { lat: 7.3878, lng: 3.8964 };
const BODIJA = { address: '12 Bodija Road', lat: 7.4352, lng: 3.9133 };
let deliverySettings: StoreSettings;
const mock = () => new MockDeliveryProvider({ kitchen: KITCHEN, radiusKm: 10, id: 'test-mock' });
const dctx = (over: Record<string, unknown> = {}) => ({ ...ctx({ now: new Date() }), settings: deliverySettings, delivery: mock(), ...over });
async function newQuote() {
  const q = await quoteDelivery({ items: [{ id: item.id, qty: 2 }], ...BODIJA }, { ip: `test-${randomUUID()}`, settings: deliverySettings, provider: mock() });
  if (!q.ok) throw new Error(`quote failed: ${q.error}`);
  return q;
}
function deliveryInput(q: { quoteId: string; feeKobo: number }, over: Record<string, unknown> = {}) {
  return input({ fulfillment: 'delivery', quoteId: q.quoteId, deliveryNotes: 'Blue gate', expectedTotalKobo: computeTotals(item.price * 2, q.feeKobo).totalKobo, ...over });
}

describe('checkout', () => {
  test('happy path pickup', async () => {
    const i = input();
    const r = await checkout(i, ctx());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.orderRef).toMatch(/^FK-[2-9A-HJKMNP-Z]{4}$/);
    expect(r.trackingToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(r.authorizationUrl).toContain('/dev/paystack/');
    const { data: o } = await db.from('orders').select('total_kobo, status, created_at, expires_at, customer_phone').eq('public_ref', r.orderRef).single();
    expect(Number(o!.total_kobo)).toBe(i.expectedTotalKobo);
    expect(o!.status).toBe('pending_payment');
    expect(o!.customer_phone).toBe(i.customer.phone);
    const ttl = new Date(o!.expires_at).getTime() - OPEN.getTime();
    expect(Math.abs(ttl - 30 * 60000)).toBeLessThan(5000);
    const { data: p } = await db.from('payments').select('authorization_url, reference').eq('order_id', (await db.from('orders').select('id').eq('public_ref', r.orderRef).single()).data!.id).single();
    expect(p!.authorization_url).toBe(r.authorizationUrl);
    expect(p!.reference).toMatch(new RegExp(`^${r.orderRef}-[2-9A-HJKMNP-Z]{6}$`));
  });

  test('same idempotencyKey returns the same order and URL', async () => {
    const i = input();
    const a = await checkout(i, ctx());
    const b = await checkout(i, ctx());
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(b.orderRef).toBe(a.orderRef);
    expect(b.authorizationUrl).toBe(a.authorizationUrl);
    expect(b.trackingToken).toBeNull();
  });

  test('concurrent taps with one idempotencyKey create one order, one Paystack link, and a working tracking link', async () => {
    const i = input();
    const [a, b] = await Promise.all([checkout(i, ctx()), checkout(i, ctx())]);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.orderRef).toBe(b.orderRef);
    expect(a.authorizationUrl).toBe(b.authorizationUrl);
    const token = a.trackingToken ?? b.trackingToken;
    expect(token).not.toBeNull();
    expect(await getTrackingView(token!)).not.toBeNull();
    const { count } = await db.from('orders').select('*', { count: 'exact', head: true }).eq('idempotency_key', i.idempotencyKey);
    expect(count).toBe(1);
  }, 20_000);

  test('a retry while Paystack is still starting never replaces the customer\'s link', async () => {
    const fake = new FakePaystackClient('http://localhost:3000');
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow: PaystackClient = { initialize: async (x) => { await gate; return fake.initialize(x); }, verify: (r) => fake.verify(r), refund: async () => { throw new Error('unused'); } };
    const i = input();
    const first = checkout(i, ctx({ paystack: slow }));
    await new Promise((r) => setTimeout(r, 1500)); // the order exists; Paystack has not answered yet
    const retry = await checkout(i, ctx());
    expect(retry).toMatchObject({ ok: false, error: 'PAYMENT_STARTING' });
    release();
    const a = await first;
    expect(a.ok).toBe(true);
    if (a.ok) expect(await getTrackingView(a.trackingToken!)).not.toBeNull();
  }, 30_000);

  test('after a failed start, a retry gets a new Paystack reference and a working link', async () => {
    const down: PaystackClient = { initialize: async () => { throw new PaystackUnavailableError('t'); }, verify: async () => { throw new PaystackUnavailableError('t'); }, refund: async () => { throw new Error('unused'); } };
    const i = input();
    expect(await checkout(i, ctx({ paystack: down }))).toMatchObject({ ok: false, error: 'PAYMENT_PROVIDER_DOWN' });
    const { data: before } = await db.from('orders').select('payments(reference)').eq('idempotency_key', i.idempotencyKey).single();
    const r = await checkout(i, ctx());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(await getTrackingView(r.trackingToken!)).not.toBeNull();
    const { data: after } = await db.from('orders').select('payments(reference)').eq('idempotency_key', i.idempotencyKey).single();
    expect(after!.payments[0].reference).not.toBe(before!.payments[0].reference);
  }, 20_000);

  test('a key whose order has expired is not replayed: the client must start a fresh attempt', async () => {
    const i = input();
    const a = await checkout(i, ctx());
    expect(a.ok).toBe(true);
    // Expired relative to this test's clock (OPEN), not the real one (the test failed after 10:00 UTC).
    await db.from('orders').update({ expires_at: new Date(OPEN.getTime() - 1000).toISOString() }).eq('idempotency_key', i.idempotencyKey);
    expect(await checkout(i, ctx())).toEqual({ ok: false, error: 'ATTEMPT_STALE' });
  });

  test('a key whose order is already paid is not replayed', async () => {
    const i = input();
    await checkout(i, ctx());
    const { data: o } = await db.from('orders').select('id').eq('idempotency_key', i.idempotencyKey).single();
    await db.rpc('transition_order', { p_order_id: o!.id, p_from: 'pending_payment', p_to: 'paid', p_expected_version: 0, p_actor: 'test' });
    expect(await checkout(i, ctx())).toEqual({ ok: false, error: 'ATTEMPT_STALE' });
  });

  test('a replay after a price change still returns the original order', async () => {
    const i = input();
    const a = await checkout(i, ctx());
    const b = await checkout({ ...i, expectedTotalKobo: 1 }, ctx());
    expect(b.ok && a.ok && b.orderRef === a.orderRef).toBe(true);
  });

  test('tampered expectedTotalKobo → PRICE_CHANGED with server breakdown, no order created', async () => {
    const i = input({ expectedTotalKobo: 100 });
    const r = await checkout(i, ctx());
    expect(r).toMatchObject({ ok: false, error: 'PRICE_CHANGED' });
    if (r.ok || r.error !== 'PRICE_CHANGED') return;
    expect(r.breakdown.totalKobo).toBe(computeTotals(item.price * 2, 0).totalKobo);
    expect(r.breakdown.lines[0]).toMatchObject({ itemId: item.id, quantity: 2, unitPriceKobo: item.price });
    const { count } = await db.from('orders').select('*', { count: 'exact', head: true }).eq('idempotency_key', i.idempotencyKey);
    expect(count).toBe(0);
  });

  test('an item not on the menu → ITEM_UNAVAILABLE or INVALID_CART-style rejection', async () => {
    const r = await checkout(input({ items: [{ id: randomUUID(), qty: 1 }] }), ctx());
    expect(r).toMatchObject({ ok: false, error: 'ITEM_UNAVAILABLE' });
  });

  test('store closed → STORE_CLOSED with the next opening time', async () => {
    const r = await checkout(input(), ctx({ now: CLOSED }));
    expect(r).toMatchObject({ ok: false, error: 'STORE_CLOSED' });
    if (!r.ok && r.error === 'STORE_CLOSED') expect(r.nextOpenAt).not.toBeNull();
  });

  test('delivery without a quote → DELIVERY_UNAVAILABLE', async () => {
    const r = await checkout(input({ fulfillment: 'delivery' }), ctx());
    expect(r).toMatchObject({ ok: false, error: 'DELIVERY_UNAVAILABLE' });
  });

  test('over the per-item cap → LIMIT_EXCEEDED', async () => {
    const r = await checkout(input({ items: [{ id: item.id, qty: 21 }] }), ctx());
    expect(r).toMatchObject({ ok: false, error: 'LIMIT_EXCEEDED', limit: 'per_item' });
  });

  test('foreign phone → INVALID_INPUT on customer.phone', async () => {
    const r = await checkout(input({ customer: { name: 'Automated Test', phone: '+44 20 7946 0958' } }), ctx());
    expect(r).toEqual({ ok: false, error: 'INVALID_INPUT', fields: ['customer.phone'] });
  });

  test('Paystack down → PAYMENT_PROVIDER_DOWN; the order stays pending', async () => {
    const down: PaystackClient = {
      initialize: async () => { throw new PaystackUnavailableError('test'); },
      verify: async () => { throw new PaystackUnavailableError('test'); },
      refund: async () => { throw new Error('unused'); },
    };
    const i = input();
    const r = await checkout(i, ctx({ paystack: down }));
    expect(r).toEqual({ ok: false, error: 'PAYMENT_PROVIDER_DOWN' });
    const { data } = await db.from('orders').select('status').eq('idempotency_key', i.idempotencyKey).single();
    expect(data!.status).toBe('pending_payment');
  });

  test('the same phone is rate limited after 5 checkouts a minute', async () => {
    const phone = testPhone(99);
    await db.from('rate_limits').delete().eq('key', `checkout:phone:${phone}`);
    // A minute boundary can split the burst across two windows, so allow up to 11 attempts:
    // at least one window must then exceed 5.
    const outcomes: string[] = [];
    for (let k = 0; k < 11 && !outcomes.includes('RATE_LIMITED'); k++) {
      const r = await checkout(input({ customer: { name: 'Automated Test', phone } }), ctx());
      outcomes.push(r.ok ? 'ok' : r.error);
    }
    expect(outcomes.at(-1)).toBe('RATE_LIMITED');
    expect(outcomes.slice(0, -1).every((o) => o === 'ok')).toBe(true);
    expect(outcomes.length).toBeGreaterThanOrEqual(6);
  }, 30_000);

  test('delivery order stores the quote\'s address and pin and charges its fee', async () => {
    const q = await newQuote();
    const i = deliveryInput(q);
    const r = await checkout(i, dctx());
    expect(r.ok).toBe(true);
    const { data: o } = await db.from('orders').select('delivery_address, delivery_lat, delivery_lng, delivery_notes, delivery_fee_kobo, quote_id, total_kobo').eq('idempotency_key', i.idempotencyKey).single();
    expect(o).toMatchObject({ delivery_address: BODIJA.address, delivery_lat: BODIJA.lat, delivery_lng: BODIJA.lng, delivery_notes: 'Blue gate', delivery_fee_kobo: q.feeKobo, quote_id: q.quoteId, total_kobo: i.expectedTotalKobo });
  });

  test('expired quote with an unchanged fee is replaced silently', async () => {
    const q = await newQuote();
    await db.from('delivery_quotes').update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq('id', q.quoteId);
    const i = deliveryInput(q);
    const r = await checkout(i, dctx());
    expect(r.ok).toBe(true);
    const { data: o } = await db.from('orders').select('quote_id, delivery_fee_kobo').eq('idempotency_key', i.idempotencyKey).single();
    expect(o!.quote_id).not.toBe(q.quoteId);
    expect(o!.delivery_fee_kobo).toBe(q.feeKobo);
  });

  test('expired quote with a new fee returns QUOTE_EXPIRED with the new quote', async () => {
    const q = await newQuote();
    // The stored quote said ₦100 less than the company now charges for this pin.
    await db.from('delivery_quotes').update({ fee_kobo: q.feeKobo - 10000, expires_at: new Date(Date.now() - 1000).toISOString() }).eq('id', q.quoteId);
    const i = deliveryInput({ quoteId: q.quoteId, feeKobo: q.feeKobo - 10000 });
    const r = await checkout(i, dctx());
    expect(r).toMatchObject({ ok: false, error: 'QUOTE_EXPIRED', newQuote: { feeKobo: q.feeKobo } });
    const { count } = await db.from('orders').select('*', { count: 'exact', head: true }).eq('idempotency_key', i.idempotencyKey);
    expect(count).toBe(0);
  });

  test('a quote cannot be used by two orders', async () => {
    const q = await newQuote();
    expect((await checkout(deliveryInput(q), dctx())).ok).toBe(true);
    expect(await checkout(deliveryInput(q, { customer: { name: 'Automated Test', phone: testPhone(77) } }), dctx())).toMatchObject({ ok: false, error: 'QUOTE_EXPIRED' });
  });

  test('preview is rate limited per IP', async () => {
    const ip = `test-${randomUUID()}`;
    // A minute boundary can split the burst across two windows: allow up to 61 calls.
    const outcomes: string[] = [];
    for (let k = 0; k < 61 && !outcomes.includes('RATE_LIMITED'); k++) {
      const r = await previewCheckout({ items: [{ id: item.id, qty: 1 }], fulfillment: 'pickup' }, { ip, now: OPEN });
      outcomes.push(r.ok ? 'ok' : r.error);
    }
    expect(outcomes.at(-1)).toBe('RATE_LIMITED');
    expect(outcomes.slice(0, -1).every((o) => o === 'ok')).toBe(true);
    expect(outcomes.length).toBeGreaterThanOrEqual(31);
  }, 90_000);
});
