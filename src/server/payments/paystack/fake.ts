import 'server-only';
import { randomBytes } from 'node:crypto';
import { CURRENCY } from '@/config/payments';
import { createAdminClient } from '@/lib/supabase/admin';
import type { InitializeInput, PaystackClient, VerifiedTransaction } from './types';

export type FakeOutcome = 'success' | 'pending' | 'failed';
/**
 * Signs fake webhooks in local development, where no Paystack key exists. Random per server
 * process (never a constant in this public repo), so only this process can produce a valid one.
 */
export const FAKE_WEBHOOK_SECRET = randomBytes(32).toString('hex');

/**
 * Local/test stand-in for Paystack (plan D2). Checkout goes to /dev/paystack/<reference>;
 * the outcome the developer picks there is stored in payments.raw.fake_outcome.
 */
export class FakePaystackClient implements PaystackClient {
  constructor(private readonly siteUrl: string) {}

  async initialize(i: InitializeInput) {
    return { authorizationUrl: `${this.siteUrl}/dev/paystack/${encodeURIComponent(i.reference)}`, accessCode: `fake_${i.reference}` };
  }

  async verify(reference: string): Promise<VerifiedTransaction> {
    const { data } = await createAdminClient()
      .from('payments')
      .select('amount_kobo, raw')
      .eq('reference', reference)
      .maybeSingle();
    const outcome = (data?.raw as { fake_outcome?: FakeOutcome } | null)?.fake_outcome;
    const status = outcome ?? 'abandoned';
    const paid = status === 'success';
    return {
      reference,
      status,
      amountKobo: data?.amount_kobo ?? 0,
      currency: CURRENCY,
      paidAt: paid ? new Date().toISOString() : null,
      channel: paid ? 'card' : null,
      feesKobo: null,
      raw: { fake: true, outcome: status },
    };
  }
}
