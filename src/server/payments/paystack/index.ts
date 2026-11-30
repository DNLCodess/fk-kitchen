import 'server-only';
import { serverEnv } from '@/lib/env';
import { FAKE_WEBHOOK_SECRET, FakePaystackClient } from './fake';
import { HttpPaystackClient } from './http';
import type { PaystackClient } from './types';

/** True when no Paystack key is configured outside production (plan D2). */
export function usingFakePaystack(): boolean {
  const env = serverEnv();
  return env.paystackSecretKey === null && env.appEnv !== 'production';
}

export function getPaystackClient(): PaystackClient {
  const env = serverEnv();
  return env.paystackSecretKey ? new HttpPaystackClient(env.paystackSecretKey) : new FakePaystackClient(env.siteUrl);
}

/** Secret used to verify webhook signatures. */
export function paystackWebhookSecret(): string {
  return serverEnv().paystackSecretKey ?? (usingFakePaystack() ? FAKE_WEBHOOK_SECRET : '');
}

export * from './types';
