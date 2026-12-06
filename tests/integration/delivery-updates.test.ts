import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

const alerts = vi.hoisted(() => [] as unknown[][]);
vi.mock('@/server/alerts/alerts', () => ({ raiseAlert: async (...a: unknown[]) => void alerts.push(a) }));

import type { StoreSettings } from '@/server/catalog/types';
import { bookDelivery } from '@/server/delivery/booking';
import { MockDeliveryProvider } from '@/server/delivery/mock';
import { applyDeliveryUpdate, pollDeliveries, processDeliveryEvent } from '@/server/delivery/updates';
import { receiveDeliveryWebhook } from '@/server/delivery/webhook';
import type { DeliveryProvider, NormalizedStatus } from '@/server/delivery/types';
import { adminClient, deleteTestOrders } from './clients';
import { deliveryOrder, deliverySettings, mockProvider } from './delivery-fixtures';

const db = adminClient();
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
afterAll(async () => {
  await db.from('webhook_events').delete().eq('source', 'delivery:test-mock');
  await deleteTestOrders();
});

/** A paid delivery order with a booked mock rider. */
async function booked(status = 'preparing') {
  const orderId = await deliveryOrder({ paidFee: fee, status });
  expect(await bookDelivery({ orderId }, { provider: mockProvider(), settings })).toBe('booked');
  const { data: d } = await db.from('deliveries').select('provider_ref').eq('order_id', orderId).single();
  return { orderId, providerRef: d!.provider_ref! };
}
const update = (providerRef: string, status: NormalizedStatus, at = new Date()) =>
  applyDeliveryUpdate({ providerRef, status, at, raw: {}, rider: status === 'rider_assigned' ? { name: 'Tunde', phone: '+2348011111111' } : undefined }, { settings });
const orderOf = async (id: string) => (await db.from('orders').select('status, attention').eq('id', id).single()).data!;
const deliveryOf = async (id: string) =>
  (await db.from('deliveries').select('status, rider_name, rider_phone, rebooked').eq('order_id', id).order('created_at')).data!;

describe('delivery updates', () => {
  test('a signed webhook is stored once and queued; a badly signed one is 401 and stores nothing', async () => {
    const p = mockProvider();
    const body = JSON.stringify({ eventId: `evt_${randomUUID()}`, providerRef: 'mock_none', status: 'rider_assigned', at: new Date().toISOString() });
    const req = () => new Request('http://x/api/webhooks/delivery/test-mock', { method: 'POST', body, headers: { 'x-mock-signature': p.sign(body) } });
    expect(await receiveDeliveryWebhook('test-mock', req(), { settings, provider: p })).toEqual({ status: 200 });
    expect(await receiveDeliveryWebhook('test-mock', req(), { settings, provider: p })).toEqual({ status: 200 });
    const { data: rows } = await db.from('webhook_events').select('id').eq('source', 'delivery:test-mock').eq('event_key', JSON.parse(body).eventId);
    expect(rows).toHaveLength(1);
    const { data: jobs } = await db.from('jobs').select('id').eq('dedupe_key', `pde:${rows![0].id}`);
    expect(jobs).toHaveLength(1);
    await db.from('jobs').delete().eq('dedupe_key', `pde:${rows![0].id}`);

    const forged = new Request('http://x', { method: 'POST', body: body.replace('evt_', 'evt_x'), headers: { 'x-mock-signature': 'forged' } });
    expect(await receiveDeliveryWebhook('test-mock', forged, { settings, provider: p })).toEqual({ status: 401 });
    const { count } = await db.from('webhook_events').select('*', { count: 'exact', head: true }).eq('event_key', JSON.parse(body.replace('evt_', 'evt_x')).eventId);
    expect(count).toBe(0);
  });

  test('a stored webhook event is applied by its job', async () => {
    const { orderId, providerRef } = await booked();
    const p = mockProvider();
    const body = JSON.stringify({ eventId: `evt_${randomUUID()}`, providerRef, status: 'rider_assigned', rider: { name: 'Tunde', phone: '+2348011111111' }, at: new Date().toISOString() });
    await receiveDeliveryWebhook('test-mock', new Request('http://x', { method: 'POST', body, headers: { 'x-mock-signature': p.sign(body) } }), { settings, provider: p });
    const { data: ev } = await db.from('webhook_events').select('id').eq('event_key', JSON.parse(body).eventId).single();
    await processDeliveryEvent({ webhookEventId: ev!.id }, { settings });
    expect((await deliveryOf(orderId))[0]).toMatchObject({ status: 'rider_assigned', rider_name: 'Tunde', rider_phone: '+2348011111111' });
    await db.from('jobs').delete().eq('dedupe_key', `pde:${ev!.id}`);
  });

  test('picked_up moves a preparing order to out_for_delivery', async () => {
    const { orderId, providerRef } = await booked('preparing');
    expect(await update(providerRef, 'picked_up')).toBe('applied');
    expect((await orderOf(orderId)).status).toBe('out_for_delivery');
  });

  test('delivered completes the order', async () => {
    const { orderId, providerRef } = await booked('ready');
    await update(providerRef, 'delivered');
    expect((await orderOf(orderId)).status).toBe('delivered');
  });

  test('out-of-order and duplicate updates never regress the delivery', async () => {
    const { orderId, providerRef } = await booked('ready');
    expect(await update(providerRef, 'picked_up')).toBe('applied');
    expect(await update(providerRef, 'rider_assigned')).toBe('ignored');
    expect(await update(providerRef, 'picked_up')).toBe('ignored');
    expect((await deliveryOf(orderId))[0].status).toBe('picked_up');
    expect((await orderOf(orderId)).status).toBe('out_for_delivery');
  });

  test('a failed drop-off flags the order for the owner', async () => {
    const { orderId, providerRef } = await booked('ready');
    await update(providerRef, 'picked_up');
    await update(providerRef, 'failed');
    expect((await orderOf(orderId)).attention).toBe('delivery_failed');
    expect(alerts.map((a) => a[0])).toContain('delivery_failed');
  });

  test('a first rider cancellation re-books once; a second flags rider_cancelled', async () => {
    const { orderId, providerRef } = await booked('preparing');
    MockDeliveryProvider.setStatus(providerRef, 'cancelled'); // the company cancelled it on their side
    await update(providerRef, 'cancelled');
    const { data: jobs } = await db.from('jobs').select('dedupe_key').eq('dedupe_key', `book_delivery:${orderId}:rebook`);
    expect(jobs).toHaveLength(1);
    expect((await orderOf(orderId)).attention).toBeNull();
    // The re-booking runs and the second rider cancels too.
    expect(await bookDelivery({ orderId }, { provider: mockProvider(), settings })).toBe('booked');
    const second = (await db.from('deliveries').select('provider_ref').eq('order_id', orderId).eq('status', 'booked').single()).data!.provider_ref!;
    expect(second).not.toBe(providerRef);
    MockDeliveryProvider.setStatus(second, 'cancelled');
    await update(second, 'cancelled');
    expect((await orderOf(orderId)).attention).toBe('rider_cancelled');
    expect(await deliveryOf(orderId)).toHaveLength(2);
  });

  test('a delivery the company has gone silent on for 15 minutes is flagged delivery_stale', async () => {
    const { orderId } = await booked('preparing');
    const old = new Date(Date.now() - 16 * 60_000).toISOString();
    await db.from('deliveries').update({ created_at: old, last_status_at: old, last_polled_at: old }).eq('order_id', orderId);
    const silent = { ...mockProvider(), id: 'test-mock', getStatus: async () => { throw new Error('company API down'); } } as unknown as DeliveryProvider;
    await pollDeliveries(new Date(), { settings, providerFor: () => silent, orderIds: [orderId] });
    expect((await orderOf(orderId)).attention).toBe('delivery_stale');
  });

  test('polling applies the company\'s latest status', async () => {
    const { orderId, providerRef } = await booked('ready');
    MockDeliveryProvider.setStatus(providerRef, 'picked_up');
    await pollDeliveries(new Date(), { settings, providerFor: () => mockProvider(), orderIds: [orderId] });
    expect((await orderOf(orderId)).status).toBe('out_for_delivery');
  });
});
