import type { CheckoutResult } from './checkout';

/** HTTP status for a checkout result (spec §9.1). */
export function checkoutHttpStatus(r: Pick<CheckoutResult, 'ok'> & { error?: string }): number {
  if (r.ok) return 200;
  switch (r.error) {
    case 'PRICE_CHANGED':
    case 'QUOTE_EXPIRED':
    case 'ITEM_UNAVAILABLE':
    case 'PAYMENT_STARTING':
    case 'ATTEMPT_STALE':
      return 409;
    case 'STORE_CLOSED':
      return 423;
    case 'RATE_LIMITED':
      return 429;
    case 'PAYMENT_PROVIDER_DOWN':
      return 503;
    default:
      return 422;
  }
}
