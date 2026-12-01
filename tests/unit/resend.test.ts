import { expect, test } from 'vitest';
import { ResendSender } from '@/server/alerts/resend';

test('posts the alert to Resend with an idempotency key', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ id: 'em_1' }), { status: 200 });
  }) as unknown as typeof fetch;
  const sender = new ResendSender({ apiKey: 're_test', from: 'FK Kitchen <alerts@fk.ng>', to: 'owner@gmail.com' }, f);
  await sender.send({ subject: 'Order FK-4M8D needs you', text: 'Details', key: 'alert:dispute:abc' });
  expect(calls[0].url).toBe('https://api.resend.com/emails');
  const headers = calls[0].init.headers as Record<string, string>;
  expect(headers.Authorization).toBe('Bearer re_test');
  expect(headers['Idempotency-Key']).toBe('alert:dispute:abc');
  expect(JSON.parse(String(calls[0].init.body))).toEqual({ from: 'FK Kitchen <alerts@fk.ng>', to: ['owner@gmail.com'], subject: 'Order FK-4M8D needs you', text: 'Details' });
});

test('a Resend error throws so the job retries', async () => {
  const f = (async () => new Response('{"message":"bad"}', { status: 500 })) as unknown as typeof fetch;
  const sender = new ResendSender({ apiKey: 'k', from: 'a@b.ng', to: 'c@d.ng' }, f);
  await expect(sender.send({ subject: 's', text: 't', key: 'k1' })).rejects.toThrow(/Resend/);
});
