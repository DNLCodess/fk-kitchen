import { afterAll, describe, expect, test } from 'vitest';
import { FakePaystackClient } from '@/server/payments/paystack/fake';
import { PaystackRejectedError } from '@/server/payments/paystack/types';
import { adminClient, deleteTestOrders, seedOrder } from './clients';

afterAll(deleteTestOrders);

/** A payment the fake created (it remembers the callback, as at initialize). */
async function paymentFor(amount: number, raw?: { fake_outcome: string }, opts: { fake?: boolean } = { fake: true }) {
  const orderId = await seedOrder();
  const reference = `FKTEST-${orderId.slice(0, 8)}`;
  const rawValue = opts.fake ? { fake_callback: 'http://localhost:3000/track/x', ...(raw ?? {}) } : (raw ?? null);
  await adminClient().from('payments').insert({ order_id: orderId, reference, amount_kobo: amount, raw: rawValue });
  return reference;
}

describe('FakePaystackClient', () => {
  const fake = new FakePaystackClient('http://localhost:3000');

  test('initialize points at the dev checkout page', async () => {
    const r = await fake.initialize({ reference: 'R-1', amountKobo: 100, email: 'a@b.ng', callbackUrl: 'x', metadata: {} });
    expect(r.authorizationUrl).toBe('http://localhost:3000/dev/paystack/R-1');
  });

  test('refuses to verify a payment it did not create (never touches real payments)', async () => {
    const ref = await paymentFor(500, undefined, { fake: false });
    await expect(fake.verify(ref)).rejects.toBeInstanceOf(PaystackRejectedError);
  });

  test('rejects a reused reference, as Paystack does', async () => {
    const ref = await paymentFor(500);
    await expect(fake.initialize({ reference: ref, amountKobo: 500, email: 'a@b.ng', callbackUrl: 'x', metadata: {} })).rejects.toBeInstanceOf(PaystackRejectedError);
  });

  test('initialize remembers the callback URL, as Paystack does', async () => {
    const ref = await paymentFor(500, undefined, { fake: false });
    await fake.initialize({ reference: ref, amountKobo: 500, email: 'a@b.ng', callbackUrl: 'http://localhost:3000/track/abc', metadata: {} });
    const { data } = await adminClient().from('payments').select('raw').eq('reference', ref).single();
    expect(data!.raw).toMatchObject({ fake_callback: 'http://localhost:3000/track/abc' });
  });

  test('an unpaid checkout verifies as abandoned', async () => {
    const ref = await paymentFor(91371);
    expect((await fake.verify(ref)).status).toBe('abandoned');
  });

  test('a success outcome verifies with the exact amount in NGN', async () => {
    const ref = await paymentFor(91371, { fake_outcome: 'success' });
    expect(await fake.verify(ref)).toMatchObject({ reference: ref, status: 'success', amountKobo: 91371, currency: 'NGN' });
  });

  test('pending and failed outcomes are reported as such', async () => {
    expect((await fake.verify(await paymentFor(500, { fake_outcome: 'pending' }))).status).toBe('pending');
    expect((await fake.verify(await paymentFor(500, { fake_outcome: 'failed' }))).status).toBe('failed');
  });
});
