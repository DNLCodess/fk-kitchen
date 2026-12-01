import { createHmac } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import fixture from '../fixtures/paystack/verify-success.json';
import { HttpPaystackClient } from '@/server/payments/paystack/http';
import { PaystackRejectedError, PaystackUnavailableError } from '@/server/payments/paystack/types';
import { verifyPaystackSignature } from '@/server/payments/paystack/signature';

type Call = { url: string; init: RequestInit };
const stub = (status: number, body: unknown, calls: Call[] = []) =>
  (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;

describe('HttpPaystackClient', () => {
  test('initialize posts kobo amount, reference and callback, returns url', async () => {
    const calls: Call[] = [];
    const client = new HttpPaystackClient('sk_test_abc', stub(200, { status: true, message: 'ok', data: { authorization_url: 'https://checkout.paystack.com/x', access_code: 'ac_1', reference: 'R1' } }, calls));
    const res = await client.initialize({ reference: 'R1', amountKobo: 91371, email: 'a@b.ng', callbackUrl: 'https://fk.ng/track/t', metadata: { order_ref: 'FK-4M8D' } });
    expect(res).toEqual({ authorizationUrl: 'https://checkout.paystack.com/x', accessCode: 'ac_1' });
    expect(calls[0].url).toBe('https://api.paystack.co/transaction/initialize');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer sk_test_abc');
    const body = JSON.parse(String(calls[0].init.body));
    expect(body).toMatchObject({ amount: 91371, currency: 'NGN', reference: 'R1', callback_url: 'https://fk.ng/track/t', email: 'a@b.ng' });
    expect(JSON.parse(body.metadata)).toEqual({ order_ref: 'FK-4M8D' });
  });

  test('verify maps a success response', async () => {
    const calls: Call[] = [];
    const client = new HttpPaystackClient('sk_test_abc', stub(200, fixture, calls));
    const tx = await client.verify('FK-4M8D-AB12CD');
    expect(calls[0].url).toBe('https://api.paystack.co/transaction/verify/FK-4M8D-AB12CD');
    expect(tx).toMatchObject({ reference: 'FK-4M8D-AB12CD', status: 'success', amountKobo: 91371, currency: 'NGN', paidAt: '2026-11-30T10:15:04.000Z', channel: 'card', feesKobo: 1371 });
  });

  test('an unrecognised status is treated as pending', async () => {
    const body = { ...fixture, data: { ...fixture.data, status: 'something_new' } };
    const tx = await new HttpPaystackClient('k', stub(200, body)).verify('R');
    expect(tx.status).toBe('pending');
  });

  test('5xx throws PaystackUnavailableError', async () => {
    await expect(new HttpPaystackClient('k', stub(502, 'bad gateway')).verify('R')).rejects.toBeInstanceOf(PaystackUnavailableError);
  });

  test('network failure or timeout throws PaystackUnavailableError', async () => {
    const boom = (async () => { throw new DOMException('timed out', 'TimeoutError'); }) as unknown as typeof fetch;
    await expect(new HttpPaystackClient('k', boom).verify('R')).rejects.toBeInstanceOf(PaystackUnavailableError);
  });

  test('malformed response throws PaystackUnavailableError', async () => {
    await expect(new HttpPaystackClient('k', stub(200, { status: true, data: { nope: 1 } })).verify('R')).rejects.toBeInstanceOf(PaystackUnavailableError);
  });

  test('4xx rejection throws PaystackRejectedError', async () => {
    await expect(new HttpPaystackClient('k', stub(400, { status: false, message: 'Transaction reference not found' })).verify('R')).rejects.toBeInstanceOf(PaystackRejectedError);
  });
});

describe('HttpPaystackClient.refund', () => {
  test('posts the transaction reference and kobo amount, returns the provider ref and status', async () => {
    const calls: Call[] = [];
    const client = new HttpPaystackClient('sk_test_abc', stub(200, { status: true, message: 'Refund has been queued for processing', data: { id: 3018284, status: 'pending' } }, calls));
    const r = await client.refund('FK-4M8D-AB12CD', 270000, 'Customer cancelled');
    expect(calls[0].url).toBe('https://api.paystack.co/refund');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ transaction: 'FK-4M8D-AB12CD', amount: 270000, currency: 'NGN', merchant_note: 'Customer cancelled' });
    expect(r).toEqual({ providerRef: '3018284', status: 'pending' });
  });
  test('maps processed and failed, and treats anything else as pending', async () => {
    const run = (status: string) => new HttpPaystackClient('k', stub(200, { status: true, data: { id: 1, status } })).refund('R', 1, 'x');
    expect((await run('processed')).status).toBe('processed');
    expect((await run('failed')).status).toBe('failed');
    expect((await run('needs-attention')).status).toBe('pending');
  });
});

describe('verifyPaystackSignature', () => {
  const secret = 'sk_test_secret';
  const body = '{"event":"charge.success","data":{"reference":"R"}}';
  const sig = createHmac('sha512', secret).update(body).digest('hex');
  test('valid signature passes', () => expect(verifyPaystackSignature(body, sig, secret)).toBe(true));
  test('tampered body fails', () => expect(verifyPaystackSignature(body.replace('R', 'S'), sig, secret)).toBe(false));
  test('missing or malformed header fails', () => {
    expect(verifyPaystackSignature(body, null, secret)).toBe(false);
    expect(verifyPaystackSignature(body, 'abc', secret)).toBe(false);
  });
});
