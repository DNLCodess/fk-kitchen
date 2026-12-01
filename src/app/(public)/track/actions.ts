'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { clientIp } from '@/server/security/request';
import { getTrackingView, lookupOrder, verifyForCustomer } from '@/server/tracking/tracking';
import type { TrackingView } from '@/server/tracking/view-model';

/** "Check payment" / "I've sent the money": verify with Paystack now (FR-14a, E53). */
export async function checkPaymentAction(token: string): Promise<TrackingView | null> {
  await verifyForCustomer(token);
  return getTrackingView(token);
}

/** Current state of an order the device remembers paying for (no verification, no side effects). */
export async function pendingStatusAction(token: string): Promise<TrackingView | null> {
  return getTrackingView(token);
}

export type LookupState = { error: string | null };

/** "Find your order" by phone and order ref (FR-35). */
export async function lookupOrderAction(_prev: LookupState, form: FormData): Promise<LookupState> {
  const result = await lookupOrder(
    { phone: String(form.get('phone') ?? ''), ref: String(form.get('ref') ?? '') },
    { ip: clientIp(await headers()) },
  );
  if (result.found) redirect(`/track/${result.token}`);
  return {
    error: result.rateLimited
      ? 'Too many tries. Please wait a few minutes, or message us on WhatsApp.'
      : "We couldn't find an order with that phone number and order number. Check both and try again.",
  };
}
