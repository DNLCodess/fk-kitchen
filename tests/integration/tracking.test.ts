import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { computeTotals } from '@/lib/paystack-fee';
import { checkout } from '@/server/checkout/checkout';
import { getTrackingView, lookupOrder, verifyForCustomer } from '@/server/tracking/tracking';
import { adminClient, deleteTestOrders, testPhone } from './clients';

afterAll(async () => {
  await db.from('rate_limits').delete().eq('key', 'lookup:ref:FK-ZZZZ');
  await deleteTestOrders();
});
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
    expect(await lookupOrder({ phone: testPhone(98), ref: o.ref }, { ip: `test-${randomUUID()}` })).toEqual({ found: false });
    expect(await lookupOrder({ phone: o.phone, ref: 'FK-ZZZZ' }, { ip: `test-${randomUUID()}` })).toEqual({ found: false });
  }, SLOW);

  test('lookup accepts any phone format and lower-case ref; the old link keeps working', async () => {
    const o = await placed();
    const local = `0${o.phone.slice(4)}`;
    const r = await lookupOrder({ phone: local, ref: o.ref.toLowerCase() }, { ip: `test-${randomUUID()}` });
    expect(r.found).toBe(true);
    if (!r.found) return;
    expect(r.token).not.toBe(o.token);
    expect((await getTrackingView(r.token))!.ref).toBe(o.ref);
    expect((await getTrackingView(o.token))!.ref).toBe(o.ref);
  }, SLOW);

  test('lookup is limited per phone number, whatever the IP', async () => {
    const o = await placed();
    const results = [];
    for (let k = 0; k < 6; k++) results.push(await lookupOrder({ phone: o.phone, ref: 'FK-ZZZZ' }, { ip: `test-${randomUUID()}` }));
    expect(results[5]).toMatchObject({ found: false, rateLimited: true });
    // Even the right ref is refused once the phone is locked.
    expect(await lookupOrder({ phone: o.phone, ref: o.ref }, { ip: `test-${randomUUID()}` })).toMatchObject({ found: false, rateLimited: true });
  }, SLOW);

  test('customer-triggered verification is rate limited per order', async () => {
    const o = await placed();
    for (let k = 0; k < 9; k++) await verifyForCustomer(o.token);
    const { data } = await db.from('orders').select('payments(verify_count)').eq('public_ref', o.ref).single();
    expect(data!.payments[0].verify_count).toBeLessThanOrEqual(6);
    expect(data!.payments[0].verify_count).toBeGreaterThanOrEqual(1);
  }, 30_000);

  test('lookup is rate limited per IP', async () => {
    const ip = `test-${randomUUID()}`;
    const results = [];
    for (let k = 0; k < 6; k++) results.push(await lookupOrder({ phone: testPhone(98), ref: 'FK-ZZZZ' }, { ip }));
    expect(results[5]).toMatchObject({ found: false, rateLimited: true });
  }, SLOW);

  test('lookup links expire', async () => {
    const o = await placed();
    const r = await lookupOrder({ phone: o.phone, ref: o.ref }, { ip: `test-${randomUUID()}` });
    if (!r.found) throw new Error('not found');
    const { hashTrackingToken } = await import('@/server/security/tokens');
    await db.from('order_access_tokens').update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq('token_hash', hashTrackingToken(r.token));
    expect(await getTrackingView(r.token)).toBeNull();
    expect((await getTrackingView(o.token))!.ref).toBe(o.ref);
  }, SLOW);

  test('an order keeps at most its 3 newest lookup links', async () => {
    const o = await placed();
    const tokens: string[] = [];
    for (let k = 0; k < 4; k++) {
      const r = await lookupOrder({ phone: o.phone, ref: o.ref }, { ip: `test-${randomUUID()}` });
      if (r.found) tokens.push(r.token);
    }
    expect(tokens).toHaveLength(4);
    expect(await getTrackingView(tokens[0])).toBeNull();
    for (const t of tokens.slice(1)) expect((await getTrackingView(t))!.ref).toBe(o.ref);
  }, 30_000);

  test('a pending bank transfer shows as pending_bank after the customer returns, and stays that way', async () => {
    const o = await placed();
    const { data: ord } = await db.from('orders').select('id, payments(reference)').eq('public_ref', o.ref).single();
    const { setFakeFields } = await import('@/server/payments/paystack/fake');
    await setFakeFields(ord!.payments[0].reference, { fake_outcome: 'pending' });
    await verifyForCustomer(o.token);
    expect((await getTrackingView(o.token))!.paymentState).toBe('pending_bank');
    await db.from('payments').update({ last_verified_at: null }).eq('reference', ord!.payments[0].reference);
    await db.from('rate_limits').delete().eq('key', `verify:${ord!.id}`);
    await verifyForCustomer(o.token);
    expect((await getTrackingView(o.token))!.paymentState).toBe('pending_bank');
  }, SLOW);
});
