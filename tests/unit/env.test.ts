import { describe, expect, test } from 'vitest';
import { parseServerEnv } from '@/lib/env';

const base = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_x',
  JOBS_SECRET: 'a'.repeat(32),
};

describe('parseServerEnv', () => {
  test('rejects a live key outside production', () => {
    expect(() => parseServerEnv({ ...base, APP_ENV: 'local', PAYSTACK_SECRET_KEY: 'sk_live_x' })).toThrow(/live Paystack key/);
  });
  test('rejects a test key in production', () => {
    expect(() =>
      parseServerEnv({ ...base, APP_ENV: 'production', SITE_URL: 'https://fk.ng', PAYSTACK_SECRET_KEY: 'sk_test_x' }),
    ).toThrow(/test Paystack key/);
  });
  test('requires a key in production', () => {
    expect(() => parseServerEnv({ ...base, APP_ENV: 'production', SITE_URL: 'https://fk.ng' })).toThrow(/PAYSTACK_SECRET_KEY/);
  });
  test('allows an empty key locally (fake Paystack)', () => {
    expect(parseServerEnv({ ...base, APP_ENV: 'local', PAYSTACK_SECRET_KEY: '' }).paystackSecretKey).toBeNull();
  });
  test('requires JOBS_SECRET of at least 32 chars', () => {
    expect(() => parseServerEnv({ ...base, APP_ENV: 'local', JOBS_SECRET: 'short' })).toThrow(/JOBS_SECRET/);
  });
  test('SITE_URL defaults locally and is required in production', () => {
    expect(parseServerEnv({ ...base, APP_ENV: 'local' }).siteUrl).toBe('http://localhost:3000');
    expect(() => parseServerEnv({ ...base, APP_ENV: 'production', PAYSTACK_SECRET_KEY: 'sk_live_x', RECEIPT_FALLBACK_EMAIL: 'k@gmail.com' })).toThrow(/SITE_URL/);
  });
  test('requires APP_ENV explicitly (no silent default)', () => {
    expect(() => parseServerEnv({ ...base })).toThrow(/APP_ENV/);
  });
  test('requires a Paystack key in preview (the fake is local-only)', () => {
    expect(() => parseServerEnv({ ...base, APP_ENV: 'preview' })).toThrow(/PAYSTACK_SECRET_KEY/);
    expect(parseServerEnv({ ...base, APP_ENV: 'preview', PAYSTACK_SECRET_KEY: 'sk_test_x' }).paystackSecretKey).toBe('sk_test_x');
  });
  test('requires a receipt fallback email in production, defaults to an undeliverable one locally', () => {
    expect(() => parseServerEnv({ ...base, APP_ENV: 'production', SITE_URL: 'https://fk.ng', PAYSTACK_SECRET_KEY: 'sk_live_x' })).toThrow(/RECEIPT_FALLBACK_EMAIL/);
    expect(parseServerEnv({ ...base, APP_ENV: 'local' }).receiptFallbackEmail).toBe('orders@example.com');
  });

  test('production needs Resend settings for owner alerts', () => {
    const prod = { ...base, APP_ENV: 'production', SITE_URL: 'https://fk.ng', PAYSTACK_SECRET_KEY: 'sk_live_x', RECEIPT_FALLBACK_EMAIL: 'k@gmail.com' };
    expect(() => parseServerEnv(prod)).toThrow(/RESEND_API_KEY/);
    expect(parseServerEnv({ ...prod, RESEND_API_KEY: 're_x', ALERT_EMAIL_TO: 'o@gmail.com', ALERT_EMAIL_FROM: 'FK <a@fk.ng>' }).alerts).toEqual({ apiKey: 're_x', to: 'o@gmail.com', from: 'FK <a@fk.ng>' });
    expect(parseServerEnv({ ...base, APP_ENV: 'local' }).alerts).toBeNull();
  });

  test('the mock delivery provider is refused in production and allowed locally', () => {
    const prod = { ...base, APP_ENV: 'production', SITE_URL: 'https://fk.ng', PAYSTACK_SECRET_KEY: 'sk_live_x', RECEIPT_FALLBACK_EMAIL: 'k@gmail.com', RESEND_API_KEY: 're_x', ALERT_EMAIL_TO: 'o@gmail.com', ALERT_EMAIL_FROM: 'a@fk.ng' };
    expect(() => parseServerEnv({ ...prod, DELIVERY_PROVIDER: 'mock' })).toThrow(/DELIVERY_PROVIDER/);
    expect(parseServerEnv(prod).deliveryProvider).toBeNull();
    expect(parseServerEnv({ ...base, APP_ENV: 'local', DELIVERY_PROVIDER: 'mock' }).deliveryProvider).toBe('mock');
  });

  test('demo mode allows a deployed preview without a Paystack key, and is refused in production', () => {
    expect(() => parseServerEnv({ ...base, APP_ENV: 'preview' })).toThrow(/PAYSTACK_SECRET_KEY/);
    expect(parseServerEnv({ ...base, APP_ENV: 'preview', DEMO_MODE: '1' })).toMatchObject({ demo: true, paystackSecretKey: null });
    const prod = { ...base, APP_ENV: 'production', SITE_URL: 'https://fk.ng', PAYSTACK_SECRET_KEY: 'sk_live_x', RECEIPT_FALLBACK_EMAIL: 'k@gmail.com', RESEND_API_KEY: 're_x', ALERT_EMAIL_TO: 'o@gmail.com', ALERT_EMAIL_FROM: 'a@fk.ng' };
    expect(() => parseServerEnv({ ...prod, DEMO_MODE: '1' })).toThrow(/DEMO_MODE/);
    expect(parseServerEnv({ ...base, APP_ENV: 'local' }).demo).toBe(false);
  });

  test('without SITE_URL, a Vercel deploy uses its production address', () => {
    expect(parseServerEnv({ ...base, APP_ENV: 'preview', DEMO_MODE: '1', VERCEL_PROJECT_PRODUCTION_URL: 'fk-kitchen.vercel.app' }).siteUrl).toBe('https://fk-kitchen.vercel.app');
    expect(parseServerEnv({ ...base, APP_ENV: 'local' }).siteUrl).toBe('http://localhost:3000');
  });

  test('accepts a valid production configuration', () => {
    const env = parseServerEnv({ ...base, APP_ENV: 'production', SITE_URL: 'https://fk.ng/', PAYSTACK_SECRET_KEY: 'sk_live_x', RECEIPT_FALLBACK_EMAIL: 'kitchen@gmail.com', RESEND_API_KEY: 're_x', ALERT_EMAIL_TO: 'o@gmail.com', ALERT_EMAIL_FROM: 'a@fk.ng' });
    expect(env).toMatchObject({ appEnv: 'production', paystackSecretKey: 'sk_live_x', siteUrl: 'https://fk.ng' });
  });
});
