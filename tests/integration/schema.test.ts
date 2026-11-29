import { describe, expect, test } from 'vitest';
import { adminClient, anonClient, seedOrder } from './clients';

describe('seed data', () => {
  test('menu has the 7 launch items with Egg & Fish featured', async () => {
    const { data, error } = await adminClient().from('menu_items').select('*').order('sort_order');
    expect(error).toBeNull();
    expect(data).toHaveLength(7);
    const ef = data!.find((r) => r.slug === 'egg-and-fish')!;
    expect(Number(ef.price_kobo)).toBe(90000);
    expect(ef.is_featured).toBe(true);
    expect(ef.badge).toBe('Best Seller');
  });

  test('store settings default to 09:00–17:00', async () => {
    const { data } = await adminClient().from('store_settings').select('*');
    expect(data).toHaveLength(1);
    expect(data![0].open_time).toBe('09:00:00');
    expect(data![0].close_time).toBe('17:00:00');
  });
});

describe('row level security', () => {
  test('anonymous users cannot read the menu table directly', async () => {
    const { data } = await anonClient().from('menu_items').select('*');
    expect(data ?? []).toHaveLength(0);
  });
  test('anonymous users cannot insert orders', async () => {
    const { error } = await anonClient()
      .from('orders')
      .insert({ public_ref: 'FK-ANON' } as never);
    expect(error).not.toBeNull();
  });
});

describe('constraints', () => {
  test('close time must be after open time', async () => {
    const { error } = await adminClient()
      .from('store_settings')
      .update({ open_time: '18:00' })
      .eq('id', true);
    expect(error).not.toBeNull();
  });
  test('menu price must be positive', async () => {
    const { error } = await adminClient()
      .from('menu_items')
      .insert({ name: 'Free', slug: 'free', price_kobo: 0 });
    expect(error).not.toBeNull();
  });
  test('order total must equal the sum of its parts', async () => {
    await expect(seedOrder({ total_kobo: 1 })).rejects.toBeTruthy();
  });
  test('only one store_settings row can exist', async () => {
    const { error } = await adminClient().from('store_settings').insert({ id: false } as never);
    expect(error).not.toBeNull();
  });
});

describe('refunds', () => {
  test('total refunds can never exceed the payment', async () => {
    const db = adminClient();
    const orderId = await seedOrder();
    try {
      const { data: pay, error } = await db
        .from('payments')
        .insert({ order_id: orderId, reference: `ref-${orderId}`, amount_kobo: 91371, status: 'success' })
        .select('id')
        .single();
      expect(error).toBeNull();
      const refund = (amount_kobo: number) =>
        db.from('refunds').insert({ payment_id: pay!.id, amount_kobo, fault: 'kitchen', reason: 'test' });
      expect((await refund(50000)).error).toBeNull();
      const over = await refund(41372);
      expect(over.error?.message).toContain('REFUND_EXCEEDS_PAYMENT');
      expect((await refund(41371)).error).toBeNull();
    } finally {
      await db.from('orders').delete().eq('id', orderId);
    }
  });

  test('a failed refund does not count toward the cap', async () => {
    const db = adminClient();
    const orderId = await seedOrder();
    try {
      const { data: pay } = await db
        .from('payments')
        .insert({ order_id: orderId, reference: `ref-${orderId}`, amount_kobo: 91371, status: 'success' })
        .select('id')
        .single();
      await db.from('refunds').insert({ payment_id: pay!.id, amount_kobo: 91371, fault: 'kitchen', reason: 'x', status: 'failed' });
      const { error } = await db.from('refunds').insert({ payment_id: pay!.id, amount_kobo: 91371, fault: 'kitchen', reason: 'retry' });
      expect(error).toBeNull();
    } finally {
      await db.from('orders').delete().eq('id', orderId);
    }
  });
});
