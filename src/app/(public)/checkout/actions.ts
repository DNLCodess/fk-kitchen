'use server';

import { headers } from 'next/headers';
import { previewCheckout } from '@/server/checkout/checkout';
import { clientIp } from '@/server/security/request';
import { CheckoutInput } from '@/server/checkout/schema';

const PreviewInput = CheckoutInput.pick({ items: true, fulfillment: true, quoteId: true });

/** Server-priced breakdown for the review step (spec FR-8). */
export async function previewAction(raw: unknown) {
  const parsed = PreviewInput.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: 'INVALID_INPUT' as const, fields: parsed.error.issues.map((i) => i.path.join('.')) };
  return previewCheckout(parsed.data, { ip: clientIp(await headers()) });
}
