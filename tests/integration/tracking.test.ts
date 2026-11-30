import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { computeTotals } from '@/lib/paystack-fee';
import { checkout } from '@/server/checkout/checkout';
import { getTrackingView, lookupOrder } from '@/server/tracking/tracking';
import { adminClient, deleteTestOrders, testPhone } from './clients';

afterAll(deleteTestOrders);
const db = adminClient();
const SLOW = 20_000;
let item: { id: string; price: number; name: string };
let n = 80;

beforeAll(async () => {
  const { data } = await db.from('menu_items').select('id, name, price_kobo').eq('is_available', true).order('sort_order').limit(1).single();
  item = { id: data!.id, name: data!.name, price: Number(data!.price_kobo) };
});

async function placed() {
  const phone = testPhone(++n);
  const r = await checkout(
    { idempotencyKey: randomUUID(), items: [{ id: item.id, qty: 2 }], customer: { name: 'Automated Test', phone }, fulfillment: 'pickup', expectedTotalKobo: computeTotals(item.price * 2, 0).totalKobo },
    { ip: `test-${randomUUID()}`, now: new Date('2026-12-01T10:00:00Z') },
  );
  if (!r.ok || !r.trackingToken) throw new Error(JSON.stringify(r));
  return { ref: r.orderRef, token: r.trackingToken, phone };
}

describe('tracking', () => {
  test('track page renders from token with empty storage', async () => {
    const o = await placed();
    const v = await getTrackingView(o.token);
    expect(v).toMatchObject({ ref: o.ref, status: 'pending_payment', paymentState: 'awaiting', fulfillment: 'pickup' });
    expect(v!.items).toEqual([{ name: item.name, qty: 2, lineTotalKobo: item.price * 2 }]);
    expect(v!.breakdown.totalKobo).toBe(computeTotals(item.price * 2, 0).totalKobo);
    expect(v!.authorizationUrl).toContain('/dev/paystack/');
    expect(v!.timeline[0].status).toBe('pending_payment');
    expect(await getTrackingView('x'.repeat(43))).toBeNull();
  }, SLOW);

  test('view never contains the customer phone, name or address', async () => {
    const o = await placed();
    const json = JSON.stringify(await getTrackingView(o.token));
    expect(json).not.toContain(o.phone);
    expect(json).not.toContain('Automated Test');
  }, SLOW);

  test('lookup with a wrong phone returns a generic not found', async () => {
    const o = await placed();
    expect(await lookupOrder({ phone: '0803 000 0000', ref: o.ref }, { ip: `test-${randomUUID()}` })).toEqual({ found: false });
    expect(await lookupOrder({ phone: o.phone, ref: 'FK-ZZZZ' }, { ip: `test-${randomUUID()}` })).toEqual({ found: false });
  }, SLOW);

  test('lookup accepts any phone format and lower-case ref, and rotates the token', async () => {
    const o = await placed();
    const local = `0${o.phone.slice(4)}`;
    const r = await lookupOrder({ phone: local, ref: o.ref.toLowerCase() }, { ip: `test-${randomUUID()}` });
    expect(r.found).toBe(true);
    if (!r.found) return;
    expect(await getTrackingView(o.token)).toBeNull();
    expect((await getTrackingView(r.token))!.ref).toBe(o.ref);
  }, SLOW);

  test('lookup is rate limited per IP', async () => {
    const ip = `test-${randomUUID()}`;
    const results = [];
    for (let k = 0; k < 6; k++) results.push(await lookupOrder({ phone: '0803 000 0000', ref: 'FK-ZZZZ' }, { ip }));
    expect(results[5]).toMatchObject({ found: false, rateLimited: true });
  }, SLOW);
});
