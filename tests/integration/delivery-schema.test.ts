import { afterAll, describe, expect, test } from 'vitest';
import { adminClient, anonClient, deleteTestOrders, seedOrder } from './clients';

afterAll(deleteTestOrders);
const db = adminClient();

describe('delivery schema (phase 4)', () => {
  test('deliveries has the hold columns', async () => {
    const orderId = await seedOrder();
    const { data: q, error: qe } = await db
      .from('delivery_quotes')
      .insert({ provider: 'test-mock', dropoff_address: '1 Test Street', dropoff_lat: 7.4, dropoff_lng: 3.9, fee_kobo: 150000, expires_at: new Date(Date.now() + 60_000).toISOString() })
      .select('id')
      .single();
    expect(qe).toBeNull();
    const { data, error } = await db
      .from('deliveries')
      .insert({ order_id: orderId, provider: 'test-mock', quoted_fee_kobo: 100000, external_ref: 'FK-TEST-X', pending_fee_kobo: 150000, pending_quote_id: q!.id })
      .select('pending_fee_kobo, pending_quote_id, rebooked, external_ref, last_status_at, price_difference_kobo')
      .single();
    expect(error).toBeNull();
    expect(data).toEqual({ pending_fee_kobo: 150000, pending_quote_id: q!.id, rebooked: false, external_ref: 'FK-TEST-X', last_status_at: null, price_difference_kobo: null });
  });

  test('delivery_stale is a valid attention reason', async () => {
    const orderId = await seedOrder();
    const { error } = await db.from('orders').update({ attention: 'delivery_stale' }).eq('id', orderId);
    expect(error).toBeNull();
  });

  test('anon cannot read delivery_quotes', async () => {
    const { data } = await anonClient().from('delivery_quotes').select('*').limit(1);
    expect(data ?? []).toHaveLength(0);
  });
});
