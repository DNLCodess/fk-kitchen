import { afterAll, describe, expect, test } from 'vitest';
import { processRefund, requestRefund } from '@/server/payments/refunds';
import { PaystackRejectedError, PaystackUnavailableError, type PaystackClient } from '@/server/payments/paystack/types';
import { adminClient, deleteTestOrders, seedOrder } from './clients';

const db = adminClient();
afterAll(async () => {
  await db.from('jobs').delete().like('dedupe_key', 'refund:%').eq('env', 'local');
  await deleteTestOrders();
});

/** A paid local test order (total 91371, fee 1371) with a successful payment. */
async function paidOrder() {
  const id = await seedOrder({ env: 'local' });
  await db.rpc('transition_order', { p_order_id: id, p_from: 'pending_payment', p_to: 'paid', p_expected_version: 0, p_actor: 'test' });
  await db.from('payments').insert({ order_id: id, reference: `ref-${id}`, amount_kobo: 91371, status: 'success' });
  return id;
}

describe('refunds', () => {
  test('a kitchen-fault refund is the full total and queues a job', async () => {
    const id = await paidOrder();
    const r = await requestRefund({ orderId: id, amountKobo: 91371, fault: 'kitchen', reason: 'ran out', ownerId: 'o1' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const { data } = await db.from('refunds').select('amount_kobo, fault, status').eq('id', r.refundId).single();
    expect(data).toEqual({ amount_kobo: 91371, fault: 'kitchen', status: 'pending' });
    const { count } = await db.from('jobs').select('*', { count: 'exact', head: true }).eq('dedupe_key', `refund:${r.refundId}`);
    expect(count).toBe(1);
  });

  test('double refund submit creates one refund', async () => {
    const id = await paidOrder();
    const input = { orderId: id, amountKobo: 91371, fault: 'kitchen' as const, reason: 'x', ownerId: 'o1' };
    const results = await Promise.all([requestRefund(input), requestRefund(input)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ ok: false, error: 'EXCEEDS_PAID' });
    const { count } = await db.from('refunds').select('*', { count: 'exact', head: true }).eq('payment_id', (await db.from('payments').select('id').eq('order_id', id).single()).data!.id);
    expect(count).toBe(1);
  });

  test('an unpaid order cannot be refunded', async () => {
    const id = await seedOrder({ env: 'local' });
    expect(await requestRefund({ orderId: id, amountKobo: 100, fault: 'kitchen', reason: 'x', ownerId: 'o1' })).toEqual({ ok: false, error: 'NOT_PAID' });
  });

  test('a failed provider refund marks the refund failed and flags refund_failed', async () => {
    const id = await paidOrder();
    const r = await requestRefund({ orderId: id, amountKobo: 1000, fault: 'customer', reason: 'x', ownerId: 'o1' });
    if (!r.ok) throw new Error('setup');
    const failing = { refund: async () => ({ providerRef: '99', status: 'failed' as const }) } as unknown as PaystackClient;
    await processRefund({ refundId: r.refundId }, failing);
    const { data: ref } = await db.from('refunds').select('status, provider_ref').eq('id', r.refundId).single();
    expect(ref).toEqual({ status: 'failed', provider_ref: '99' });
    const { data: o } = await db.from('orders').select('attention').eq('id', id).single();
    expect(o!.attention).toBe('refund_failed');
  });

  test('a refund Paystack rejects is a final failure: marked failed, flagged and alerted', async () => {
    const id = await paidOrder();
    const r = await requestRefund({ orderId: id, amountKobo: 1000, fault: 'customer', reason: 'x', ownerId: 'o1' });
    if (!r.ok) throw new Error('setup');
    const rejecting = { refund: async () => { throw new PaystackRejectedError(400, 'Insufficient balance'); } } as unknown as PaystackClient;
    await processRefund({ refundId: r.refundId }, rejecting); // must not throw (no pointless retries)
    expect((await db.from('refunds').select('status').eq('id', r.refundId).single()).data!.status).toBe('failed');
    expect((await db.from('orders').select('attention').eq('id', id).single()).data!.attention).toBe('refund_failed');
    const { count } = await db.from('jobs').select('*', { count: 'exact', head: true }).eq('dedupe_key', `alert:refund_failed:${r.refundId}`);
    expect(count).toBe(1);
  });

  test('a retry after a timeout never posts the refund twice', async () => {
    const id = await paidOrder();
    const r = await requestRefund({ orderId: id, amountKobo: 1000, fault: 'customer', reason: 'x', ownerId: 'o1' });
    if (!r.ok) throw new Error('setup');
    let posts = 0;
    const slow = { refund: async () => { posts += 1; throw new PaystackUnavailableError('timeout'); } } as unknown as PaystackClient;
    await expect(processRefund({ refundId: r.refundId }, slow)).rejects.toBeInstanceOf(PaystackUnavailableError);
    await processRefund({ refundId: r.refundId }, slow); // the job's retry
    expect(posts).toBe(1);
    const { data: o } = await db.from('orders').select('attention, attention_note').eq('id', id).single();
    expect(o!.attention).toBe('refund_failed');
    expect(o!.attention_note).toMatch(/Check the Paystack dashboard/);
  });
});
