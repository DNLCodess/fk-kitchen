import 'server-only';
import { serverEnv } from '@/lib/env';
import { FAKE_WEBHOOK_SECRET, FakePaystackClient } from './fake';
import { HttpPaystackClient } from './http';
import type { PaystackClient } from './types';

/** The fake runs only on a developer machine with no key (plan D2; env.ts enforces a key elsewhere). */
export function usingFakePaystack(): boolean {
  const env = serverEnv();
  return env.appEnv === 'local' && env.paystackSecretKey === null;
}

export function getPaystackClient(): PaystackClient {
  const env = serverEnv();
  if (env.paystackSecretKey) return new HttpPaystackClient(env.paystackSecretKey);
  if (usingFakePaystack()) return new FakePaystackClient(env.siteUrl);
  throw new Error('No Paystack key configured');
}

/** Secret used to verify webhook signatures. */
export function paystackWebhookSecret(): string {
  const key = serverEnv().paystackSecretKey;
  if (key) return key;
  if (usingFakePaystack()) return FAKE_WEBHOOK_SECRET;
  throw new Error('No Paystack key configured');
}

export * from './types';
