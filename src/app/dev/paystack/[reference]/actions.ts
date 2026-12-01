'use server';

import { createHmac } from 'node:crypto';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { runDueJobs } from '@/server/jobs/runner';
import { usingFakePaystack } from '@/server/payments/paystack';
import { FAKE_WEBHOOK_SECRET, setFakeFields, type FakeOutcome } from '@/server/payments/paystack/fake';
import { receivePaystackWebhook } from '@/server/payments/webhook';

/** Dev-only stand-in for completing a payment on Paystack's page (plan D2). */
export async function completeFakePayment(reference: string, outcome: FakeOutcome): Promise<void> {
  if (!usingFakePaystack()) throw new Error('Fake Paystack is disabled');
  await setFakeFields(reference, { fake_outcome: outcome });
  const { data } = await createAdminClient().from('payments').select('amount_kobo, raw').eq('reference', reference).single();
  if (outcome === 'success') {
    // Behave like Paystack: send a signed charge.success webhook, then process it.
    const body = JSON.stringify({ event: 'charge.success', data: { id: Date.now(), reference, status: 'success', amount: data!.amount_kobo } });
    await receivePaystackWebhook(body, createHmac('sha512', FAKE_WEBHOOK_SECRET).update(body).digest('hex'));
    await runDueJobs({ budgetMs: 5000 });
  }
  const callback = (data!.raw as { fake_callback?: string } | null)?.fake_callback;
  redirect(callback ?? '/');
}
