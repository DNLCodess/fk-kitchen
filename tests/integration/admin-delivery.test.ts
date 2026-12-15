import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@/server/alerts/alerts', () => ({ raiseAlert: async () => {} }));

import { cancelOrder } from '@/server/admin/orders';
import { ownerSwitchToPickup, redeliver, sendDeliveryLink } from '@/server/admin/delivery';
import type { StoreSettings } from '@/server/catalog/types';
import { bookDelivery, retryDelivery } from '@/server/delivery/booking';
import { MockDeliveryProvider } from '@/server/delivery/mock';
import { getTrackingView } from '@/server/tracking/tracking';
import { adminClient, deleteTestOrders } from './clients';
import { deliveryOrder, deliverySettings, mockProvider } from './delivery-fixtures';

const db = adminClient();
let settings: StoreSettings;
let fee: number;
const OWNER = '00000000-0000-4000-8000-000000000001';

beforeAll(async () => {
  settings = await deliverySettings({ manualDeliveryBands: [{ upToKm: 10, feeKobo: 120000 }] });
  fee = (await mockProvider().getQuote({ pickup: { lat: 7.3878, lng: 3.8964 }, dropoff: { lat: 7.4352, lng: 3.9133, address: 'x' }, items: [] })).feeKobo;
});
beforeEach(() => MockDeliveryProvider.reset());
afterAll(deleteTestOrders);

async function paid(status = 'preparing') {
  const orderId = await deliveryOrder({ paidFee: fee, status });
  const { data: o } = await db.from('orders').select('public_ref, total_kobo, version').eq('id', orderId).single();
  await db.from('payments').insert({ order_id: orderId, reference: `${o!.public_ref}-PAID`, amount_kobo: o!.total_kobo, status: 'success', paid_at: new Date().toISOString() });
  return { orderId, total: Number(o!.total_kobo), version: o!.version, ref: o!.public_ref };
}
const deps = () => ({ settings, providerFor: () => mockProvider() });

describe('owner delivery tools', () => {
  test('cancelling a booked delivery cancels the rider and refunds in full', async () => {
    const { orderId, total, version } = await paid();
    expect(await bookDelivery({ orderId }, { provider: mockProvider(), settings })).toBe('booked');
    mockProvider().script({ cancelFeeKobo: 30000 }); // the company charges for a late cancel
    const r = await cancelOrder({ orderId, expectedVersion: version, fault: 'kitchen', amountKobo: total, reason: 'Ran out', ownerId: OWNER }, deps());
    expect(r).toEqual({ ok: true });
    expect(MockDeliveryProvider.rides()[0].cancels).toBe(1);
    const { data: d } = await db.from('deliveries').select('status, cancellation_fee_kobo').eq('order_id', orderId).single();
    expect(d).toEqual({ status: 'cancelled', cancellation_fee_kobo: 30000 });
    const { data: refunds } = await db.from('refunds').select('amount_kobo, fault, payments!inner(order_id)').eq('payments.order_id', orderId);
    expect(refunds!.map((x) => [Number(x.amount_kobo), x.fault])).toEqual([[total, 'kitchen']]);
  });

  test('retry booking with my own rider books manually at the paid fee', async () => {
    const { orderId } = await paid();
    await db.from('orders').update({ attention: 'delivery_booking_failed', attention_note: 'No riders' }).eq('id', orderId);
    expect(await retryDelivery(orderId, OWNER, 'manual', { settings })).toEqual({ ok: true });
    const { data: d } = await db.from('deliveries').select('provider, status, booked_fee_kobo, provider_ref').eq('order_id', orderId).not('status', 'eq', 'cancelled').single();
    expect(d).toMatchObject({ provider: 'manual', status: 'booked', booked_fee_kobo: fee });
    expect((await db.from('orders').select('attention').eq('id', orderId).single()).data!.attention).toBeNull();
  });

  test('the owner can switch a delivery order to pickup, refunding the delivery fee', async () => {
    const { orderId } = await paid();
    await db.from('orders').update({ attention: 'delivery_booking_failed' }).eq('id', orderId);
    expect(await ownerSwitchToPickup(orderId, OWNER, deps())).toEqual({ ok: true });
    expect((await db.from('orders').select('fulfillment, attention').eq('id', orderId).single()).data).toEqual({ fulfillment: 'pickup', attention: null });
    const { data: refunds } = await db.from('refunds').select('amount_kobo, fault, payments!inner(order_id)').eq('payments.order_id', orderId);
    expect(refunds!.map((x) => [Number(x.amount_kobo), x.fault])).toEqual([[fee, 'provider']]);
  });

  test('sending the link issues a working tracking link in a WhatsApp message', async () => {
    const { orderId } = await paid();
    const r = await sendDeliveryLink(orderId);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.whatsappUrl).toMatch(/^https:\/\/wa\.me\/2348000000000\?text=/);
    const link = decodeURIComponent(r.whatsappUrl.split('text=')[1]).match(/\/track\/([A-Za-z0-9_-]{43})/)![1];
    expect((await getTrackingView(link))?.ref).toBeTruthy();
  });

  test('re-delivery after a failed drop-off asks the customer for the new delivery fee', async () => {
    const { orderId } = await paid('ready');
    expect(await bookDelivery({ orderId }, { provider: mockProvider(), settings })).toBe('booked');
    await db.from('deliveries').update({ status: 'failed', status_rank: 4 }).eq('order_id', orderId);
    await db.from('orders').update({ status: 'out_for_delivery', attention: 'delivery_failed' }).eq('id', orderId);
    expect(await redeliver(orderId, OWNER, { settings, provider: mockProvider() })).toEqual({ ok: true });
    const { data: d } = await db.from('deliveries').select('quoted_fee_kobo, pending_fee_kobo, status').eq('order_id', orderId).eq('status', 'requested').single();
    expect(d).toEqual({ quoted_fee_kobo: fee, pending_fee_kobo: fee + fee, status: 'requested' });
    expect((await db.from('orders').select('attention').eq('id', orderId).single()).data!.attention).toBe('delivery_price_changed');
  });
});
