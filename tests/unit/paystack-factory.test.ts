import { afterEach, describe, expect, test, vi } from 'vitest';

const env = (over: Record<string, string>) => ({
  NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_x',
  JOBS_SECRET: 'a'.repeat(32),
  ...over,
});

async function load(over: Record<string, string>) {
  vi.resetModules();
  vi.stubEnv('APP_ENV', '');
  vi.stubEnv('PAYSTACK_SECRET_KEY', '');
  vi.stubEnv('DEMO_MODE', '');
  for (const [k, v] of Object.entries(env(over))) vi.stubEnv(k, v);
  return import('@/server/payments/paystack');
}
afterEach(() => vi.unstubAllEnvs());

describe('Paystack client selection', () => {
  test('local with no key uses the fake, with a random per-process webhook secret', async () => {
    const a = await load({ APP_ENV: 'local' });
    expect(a.usingFakePaystack()).toBe(true);
    const secretA = a.paystackWebhookSecret();
    expect(secretA.length).toBeGreaterThanOrEqual(32);
    const b = await load({ APP_ENV: 'local' });
    expect(b.paystackWebhookSecret()).not.toBe(secretA);
  });
  test('with a key, the real client and the key as webhook secret', async () => {
    const m = await load({ APP_ENV: 'preview', PAYSTACK_SECRET_KEY: 'sk_test_k' });
    expect(m.usingFakePaystack()).toBe(false);
    expect(m.paystackWebhookSecret()).toBe('sk_test_k');
    expect(m.getPaystackClient().constructor.name).toBe('HttpPaystackClient');
  });
  test('demo mode on a deployed preview uses the fake checkout (owner-approved showcase)', async () => {
    const m = await load({ APP_ENV: 'preview', DEMO_MODE: '1' });
    expect(m.usingFakePaystack()).toBe(true);
    expect(m.getPaystackClient().constructor.name).toBe('FakePaystackClient');
  });
  test('demo mode with a real key still uses the real client', async () => {
    const m = await load({ APP_ENV: 'preview', DEMO_MODE: '1', PAYSTACK_SECRET_KEY: 'sk_test_k' });
    expect(m.usingFakePaystack()).toBe(false);
  });
});
