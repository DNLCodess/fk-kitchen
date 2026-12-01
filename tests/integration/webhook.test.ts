import { createHmac, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { computeTotals } from '@/lib/paystack-fee';
import { checkout } from '@/server/checkout/checkout';
import { runDueJobs } from '@/server/jobs/runner';
import { paystackWebhookSecret } from '@/server/payments/paystack';
import { setFakeFields } from '@/server/payments/paystack/fake';
import { processPaystackEvent, receivePaystackWebhook } from '@/server/payments/webhook';
import { adminClient, deleteTestOrders, testPhone } from './clients';

const db = adminClient();
const eventKeys: string[] = [];
let item: { id: string; price: number };
let n = 60;

beforeAll(async () => {
  const { data } = await db.from('menu_items').select('id, price_kobo').eq('is_available', true).order('sort_order').limit(1).single();
  item = { id: data!.id, price: Number(data!.price_kobo) };
});
afterAll(async () => {
  // Only this file's rows: the database is also production.
  const { data: evs } = await db.from('webhook_events').select('id').eq('source', 'paystack').in('event_key', eventKeys);
  const ids = (evs ?? []).map((e) => e.id);
  if (ids.length) await db.from('jobs').delete().in('dedupe_key', ids.map((id) => `pse:${id}`));
  if (eventKeys.length) await db.from('webhook_events').delete().eq('source', 'paystack').in('event_key', eventKeys);
  await deleteTestOrders();
});

async function pendingOrder() {
  const r = await checkout(
    { idempotencyKey: randomUUID(), items: [{ id: item.id, qty: 1 }], customer: { name: 'Automated Test', phone: testPhone(++n) }, fulfillment: 'pickup', expectedTotalKobo: computeTotals(item.price, 0).totalKobo },
    { ip: `test-${randomUUID()}`, now: new Date('2026-12-01T10:00:00Z') },
  );
  if (!r.ok) throw new Error(JSON.stringify(r));
  const { data: o } = await db.from('orders').select('id, payments(id, reference)').eq('public_ref', r.orderRef).single();
  return { orderId: o!.id, paymentId: o!.payments[0].id, reference: o!.payments[0].reference };
}
function signed(event: string, data: Record<string, unknown>) {
  const id = Math.floor(Math.random() * 1e12);
  const body = JSON.stringify({ event, data: { id, ...data } });
  eventKeys.push(`${event}:${id}`);
  return { body, signature: createHmac('sha512', paystackWebhookSecret()).update(body).digest('hex') };
}
const handlers = { process_paystack_event: processPaystackEvent };
const SLOW = 20_000; // each test runs a full checkout plus the job runner against the live database

describe('Paystack webhook', () => {
  test('invalid signature → 401, nothing stored', async () => {
    const { body } = signed('charge.success', { reference: 'x' });
    expect(await receivePaystackWebhook(body, 'deadbeef')).toEqual({ status: 401 });
    expect(await receivePaystackWebhook(body, null)).toEqual({ status: 401 });
    const { count } = await db.from('webhook_events').select('*', { count: 'exact', head: true }).eq('event_key', eventKeys.at(-1)!);
    expect(count).toBe(0);
  });

  test('a valid event posted twice is stored once with one job', async () => {
    const { body, signature } = signed('charge.success', { reference: `nope-${randomUUID()}` });
    expect(await receivePaystackWebhook(body, signature)).toEqual({ status: 200 });
    expect(await receivePaystackWebhook(body, signature)).toEqual({ status: 200 });
    const { data: ev } = await db.from('webhook_events').select('id, signature_ok').eq('event_key', eventKeys.at(-1)!);
    expect(ev).toHaveLength(1);
    expect(ev![0].signature_ok).toBe(true);
    const { count } = await db.from('jobs').select('*', { count: 'exact', head: true }).eq('dedupe_key', `pse:${ev![0].id}`);
    expect(count).toBe(1);
  });

  test('an event stored earlier without a job (enqueue failed) is queued when Paystack retries', async () => {
    const { body, signature } = signed('charge.dispute.create', { transaction: { reference: `nope-${randomUUID()}` } });
    const event = JSON.parse(body);
    const { data: row } = await db
      .from('webhook_events')
      .insert({ source: 'paystack', event_key: eventKeys.at(-1)!, signature_ok: true, payload: event })
      .select('id')
      .single();
    expect(await receivePaystackWebhook(body, signature)).toEqual({ status: 200 });
    const { count } = await db.from('jobs').select('*', { count: 'exact', head: true }).eq('dedupe_key', `pse:${row!.id}`);
    expect(count).toBe(1);
  });

  test('processing charge.success re-verifies and marks the order paid', async () => {
    const o = await pendingOrder();
    await setFakeFields(o.reference, { fake_outcome: 'success' });
    const { body, signature } = signed('charge.success', { reference: o.reference, status: 'success' });
    await receivePaystackWebhook(body, signature);
    await runDueJobs({ handlers });
    const { data } = await db.from('orders').select('status').eq('id', o.orderId).single();
    expect(data!.status).toBe('paid');
    const { data: ev } = await db.from('webhook_events').select('processed_at, error').eq('event_key', eventKeys.at(-1)!).single();
    expect(ev!.processed_at).not.toBeNull();
    expect(ev!.error).toBeNull();
  }, SLOW);

  test('a forged-but-signed success for an unpaid checkout does not mark it paid (re-verify wins)', async () => {
    const o = await pendingOrder(); // fake verify reports 'abandoned'
    const { body, signature } = signed('charge.success', { reference: o.reference, status: 'success', amount: 1 });
    await receivePaystackWebhook(body, signature);
    await runDueJobs({ handlers });
    const { data } = await db.from('orders').select('status').eq('id', o.orderId).single();
    expect(data!.status).toBe('pending_payment');
  }, SLOW);

  test('a dispute flags the order', async () => {
    const o = await pendingOrder();
    const { body, signature } = signed('charge.dispute.create', { transaction: { reference: o.reference } });
    await receivePaystackWebhook(body, signature);
    await runDueJobs({ handlers });
    const { data } = await db.from('orders').select('attention').eq('id', o.orderId).single();
    expect(data!.attention).toBe('dispute');
  }, SLOW);
});
