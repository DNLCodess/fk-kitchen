import { track } from '@vercel/analytics';

export type ConversionEvent = 'add_to_cart' | 'begin_checkout' | 'purchase';

/**
 * Record a conversion event through Vercel Web Analytics (FR-44). Cookieless,
 * so no consent banner is needed. Never send PII in `props` (NFR-S5): counts and
 * amounts only, never phone or address. Safe to call anywhere — never throws.
 */
export function trackEvent(name: ConversionEvent, props?: Record<string, string | number | boolean>): void {
  try {
    track(name, props);
  } catch {
    // analytics must never break the app
  }
}
