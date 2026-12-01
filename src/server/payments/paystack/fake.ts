import 'server-only';
import { randomBytes } from 'node:crypto';
import { CURRENCY } from '@/config/payments';
import { createAdminClient } from '@/lib/supabase/admin';
import { PaystackRejectedError, type InitializeInput, type PaystackClient, type RefundResult, type VerifiedTransaction } from './types';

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
    const { data } = await createAdminClient().from('payments').select('raw').eq('reference', i.reference).maybeSingle();
    // Like Paystack, a reference can be initialised only once.
    if ((data?.raw as { fake_callback?: string } | null)?.fake_callback) {
      throw new PaystackRejectedError(400, 'Duplicate Transaction Reference');
    }
    // Paystack remembers where to send the customer back; the dev checkout page reads this.
    await setFakeFields(i.reference, { fake_callback: i.callbackUrl });
    return { authorizationUrl: `${this.siteUrl}/dev/paystack/${encodeURIComponent(i.reference)}`, accessCode: `fake_${i.reference}` };
  }

  /** Refunds a payment this fake created, straight away. */
  async refund(reference: string): Promise<RefundResult> {
    const { data } = await createAdminClient().from('payments').select('raw').eq('reference', reference).maybeSingle();
    if (!(data?.raw as { fake_callback?: string } | null)?.fake_callback) throw new PaystackRejectedError(404, 'Transaction reference not found');
    return { providerRef: `fake_refund_${Date.now()}`, status: 'processed' };
  }

  async verify(reference: string): Promise<VerifiedTransaction> {
    const { data } = await createAdminClient()
      .from('payments')
      .select('amount_kobo, raw')
      .eq('reference', reference)
      .maybeSingle();
    const raw = data?.raw as { fake_outcome?: FakeOutcome; fake_callback?: string } | null;
    // Only payments this fake started: a developer machine must never re-verify a real payment.
    if (!raw?.fake_callback) throw new PaystackRejectedError(404, 'Transaction reference not found');
    const outcome = raw.fake_outcome;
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

/** Merge fields into payments.raw for the fake (dev/test only). */
export async function setFakeFields(reference: string, fields: Record<string, string>): Promise<void> {
  const db = createAdminClient();
  const { data } = await db.from('payments').select('raw').eq('reference', reference).maybeSingle();
  if (!data) return;
  const raw = { ...((data.raw as Record<string, unknown> | null) ?? {}), ...fields };
  await db.from('payments').update({ raw: raw as never }).eq('reference', reference);
}
