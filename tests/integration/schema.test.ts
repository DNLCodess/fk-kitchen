// These tests run against FK-Kitchen, which is BOTH the dev and the production database.
// Every write is either rejected by a constraint or undone in `finally`, even if an
// assertion fails, so a regression can never leave test data on the live site.
import { afterAll, describe, expect, test } from 'vitest';
import { adminClient, anonClient, deleteTestOrders, seedOrder, TEST_PHONE, TEST_REF_PREFIX } from './clients';

const TABLES = [
  'menu_items', 'store_settings', 'admins', 'orders', 'order_items', 'order_events', 'payments',
  'refunds', 'jobs', 'webhook_events', 'rate_limits', 'delivery_quotes', 'deliveries',
] as const;

afterAll(deleteTestOrders);

describe('live data shape (no exact business values: the owner edits these)', () => {
  test('menu items all have a slug and a positive price', async () => {
    const { data, error } = await adminClient().from('menu_items').select('slug, price_kobo');
    expect(error).toBeNull();
    expect(data!.length).toBeGreaterThan(0);
    for (const r of data!) {
      // Spec §2b: crawlable item URLs like /menu/egg-and-fish-moinmoin.
      expect(r.slug).toMatch(/^[a-z0-9-]+-moinmoin$/);
      expect(Number(r.price_kobo)).toBeGreaterThan(0);
    }
  });

  test('there is exactly one store_settings row with valid hours', async () => {
    const { data } = await adminClient().from('store_settings').select('open_time, close_time');
    expect(data).toHaveLength(1);
    expect(data![0].open_time < data![0].close_time).toBe(true);
  });
});

describe('row level security: anonymous visitors get nothing', () => {
  test.each(TABLES)('cannot read %s', async (table) => {
    const { data } = await anonClient().from(table).select('*').limit(1);
    expect(data ?? []).toHaveLength(0);
  });

  test('cannot insert even a fully valid order', async () => {
    const { error } = await anonClient().from('orders').insert({
      public_ref: `${TEST_REF_PREFIX}ANON-${Date.now()}`,
      tracking_token_hash: `anon-${Date.now()}`,
      idempotency_key: `anon-${Date.now()}`,
      customer_name: 'Automated Test',
      customer_phone: TEST_PHONE,
      fulfillment: 'pickup',
      subtotal_kobo: 50000,
      total_kobo: 50000,
      expires_at: new Date(Date.now() + 60000).toISOString(),
    });
    expect(error?.code).toBe('42501');
  });
});

describe('constraints (negative writes are undone if they ever succeed)', () => {
  test('close time must be after open time', async () => {
    const db = adminClient();
    const { data: before } = await db.from('store_settings').select('open_time').single();
    try {
      const { error } = await db.from('store_settings').update({ open_time: '18:00' }).eq('id', true);
      expect(error).not.toBeNull();
    } finally {
      await db.from('store_settings').update({ open_time: before!.open_time }).eq('id', true);
    }
  });

  test('menu price must be positive', async () => {
    const db = adminClient();
    const slug = `zz-test-free-${Date.now()}`;
    try {
      const { error } = await db.from('menu_items').insert({ name: 'Test free', slug, price_kobo: 0 });
      expect(error).not.toBeNull();
    } finally {
      await db.from('menu_items').delete().eq('slug', slug);
    }
  });

  test('order total must equal the sum of its parts', async () => {
    await expect(seedOrder({ total_kobo: 1 })).rejects.toBeTruthy();
  });

  test('only one store_settings row can exist', async () => {
    const db = adminClient();
    try {
      const { error } = await db.from('store_settings').insert({ id: false } as never);
      expect(error).not.toBeNull();
    } finally {
      await db.from('store_settings').delete().eq('id', false);
    }
  });
});

describe('refunds', () => {
  const paidOrder = async () => {
    const db = adminClient();
    const orderId = await seedOrder();
    const { data: pay, error } = await db
      .from('payments')
      .insert({ order_id: orderId, reference: `ref-${orderId}`, amount_kobo: 91371, status: 'success' })
      .select('id')
      .single();
    expect(error).toBeNull();
    return { db, paymentId: pay!.id };
  };

  test('total refunds can never exceed the payment', async () => {
    const { db, paymentId } = await paidOrder();
    const refund = (amount_kobo: number) =>
      db.from('refunds').insert({ payment_id: paymentId, amount_kobo, fault: 'kitchen', reason: 'test' });
    expect((await refund(50000)).error).toBeNull();
    expect((await refund(41372)).error?.message).toContain('REFUND_EXCEEDS_PAYMENT');
    expect((await refund(41371)).error).toBeNull();
  });

  test('a failed refund does not count toward the cap', async () => {
    const { db, paymentId } = await paidOrder();
    await db.from('refunds').insert({ payment_id: paymentId, amount_kobo: 91371, fault: 'kitchen', reason: 'x', status: 'failed' });
    const { error } = await db.from('refunds').insert({ payment_id: paymentId, amount_kobo: 91371, fault: 'kitchen', reason: 'retry' });
    expect(error).toBeNull();
  });

  test('concurrent refunds cannot together exceed the payment', async () => {
    const { db, paymentId } = await paidOrder();
    const results = await Promise.all(
      [0, 1, 2, 3].map(() => db.from('refunds').insert({ payment_id: paymentId, amount_kobo: 50000, fault: 'kitchen', reason: 'race' })),
    );
    expect(results.filter((r) => r.error === null)).toHaveLength(1);
  });

  test('refunds are only allowed against a successful payment', async () => {
    const db = adminClient();
    const orderId = await seedOrder();
    const { data: pay } = await db
      .from('payments')
      .insert({ order_id: orderId, reference: `ref-${orderId}`, amount_kobo: 91371, status: 'pending' })
      .select('id')
      .single();
    const { error } = await db.from('refunds').insert({ payment_id: pay!.id, amount_kobo: 1000, fault: 'kitchen', reason: 'x' });
    expect(error?.message).toContain('REFUND_PAYMENT_NOT_SUCCESSFUL');
  });
});
