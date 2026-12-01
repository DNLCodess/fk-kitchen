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

  test('accepts a valid production configuration', () => {
    const env = parseServerEnv({ ...base, APP_ENV: 'production', SITE_URL: 'https://fk.ng/', PAYSTACK_SECRET_KEY: 'sk_live_x', RECEIPT_FALLBACK_EMAIL: 'kitchen@gmail.com' });
    expect(env).toMatchObject({ appEnv: 'production', paystackSecretKey: 'sk_live_x', siteUrl: 'https://fk.ng' });
  });
});
