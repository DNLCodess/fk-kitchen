import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, test } from 'vitest';
import { adminClient, deleteTestOrders, TEST_PHONE, TEST_REF_PREFIX } from './clients';

afterAll(deleteTestOrders);

const db = adminClient();
let n = 0;
function args(over: { idem?: string; quoteId?: string; unitPrice?: number } = {}) {
  n += 1;
  const ref = `${TEST_REF_PREFIX}CO${Date.now()}${n}`;
  const unit = over.unitPrice ?? 50000;
  return {
    p_order: {
      public_ref: ref,
      tracking_token_hash: `hash-${randomUUID()}`,
      idempotency_key: over.idem ?? randomUUID(),
      customer_name: 'Automated Test',
      customer_phone: TEST_PHONE,
      customer_email: null,
      fulfillment: over.quoteId ? 'delivery' : 'pickup',
      delivery_address: over.quoteId ? 'Test address' : null,
      quote_id: over.quoteId ?? null,
      subtotal_kobo: unit * 2,
      delivery_fee_kobo: 0,
      processing_fee_kobo: 1523,
      total_kobo: unit * 2 + 1523,
      expires_at: new Date(Date.now() + 30 * 60000).toISOString(),
    },
    p_items: [{ menu_item_id: null, name_snapshot: 'Test item', unit_price_kobo: unit, quantity: 2, line_total_kobo: unit * 2 }],
    p_payment: { reference: `${ref}-PAY`, amount_kobo: unit * 2 + 1523 },
  };
}
const create = (a: ReturnType<typeof args>) => db.rpc('create_order', a as never).single<{ order_id: string; public_ref: string; created: boolean; authorization_url: string | null }>();

describe('create_order', () => {
  test('creates order, items, payment and event atomically', async () => {
    const { data, error } = await create(args());
    expect(error).toBeNull();
    expect(data!.created).toBe(true);
    const id = data!.order_id;
    const { data: o } = await db.from('orders').select('status, version').eq('id', id).single();
    expect(o).toEqual({ status: 'pending_payment', version: 0 });
    const counts = await Promise.all(
      (['order_items', 'payments', 'order_events'] as const).map((t) =>
        db.from(t).select('*', { count: 'exact', head: true }).eq('order_id', id),
      ),
    );
    expect(counts.map((c) => c.count)).toEqual([1, 1, 1]);
    const { data: pay } = await db.from('payments').select('kind, status').eq('order_id', id).single();
    expect(pay).toEqual({ kind: 'order', status: 'initialized' });
  });

  test('same idempotency key returns the existing order (sequential)', async () => {
    const idem = randomUUID();
    const a = await create(args({ idem }));
    const b = await create(args({ idem }));
    expect(a.data!.created).toBe(true);
    expect(b.data!.created).toBe(false);
    expect(b.data!.order_id).toBe(a.data!.order_id);
  });

  test('same idempotency key under concurrency creates exactly one order', async () => {
    const idem = randomUUID();
    const res = await Promise.all([0, 1, 2].map(() => create(args({ idem }))));
    expect(res.map((r) => r.error)).toEqual([null, null, null]);
    expect(res.filter((r) => r.data!.created)).toHaveLength(1);
    expect(new Set(res.map((r) => r.data!.order_id)).size).toBe(1);
  });

  test('a bad item rolls back everything', async () => {
    const a = args({ unitPrice: 0 });
    a.p_items[0].line_total_kobo = 0;
    const { error } = await create(a);
    expect(error).not.toBeNull();
    const { count } = await db.from('orders').select('*', { count: 'exact', head: true }).eq('public_ref', a.p_order.public_ref);
    expect(count).toBe(0);
  });

  test('a quote cannot be used by two orders', async () => {
    const { data: q } = await db
      .from('delivery_quotes')
      .insert({ provider: 'test', dropoff_address: 'x', dropoff_lat: 7.4, dropoff_lng: 3.9, fee_kobo: 0, expires_at: new Date(Date.now() + 600000).toISOString() })
      .select('id')
      .single();
    try {
      expect((await create(args({ quoteId: q!.id }))).error).toBeNull();
      const second = await create(args({ quoteId: q!.id }));
      expect(second.error?.code).toBe('23505');
    } finally {
      await deleteTestOrders();
      await db.from('delivery_quotes').delete().eq('id', q!.id);
    }
  });
});
