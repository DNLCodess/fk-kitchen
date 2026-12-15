import { z } from 'zod';

export type AppEnv = 'local' | 'preview' | 'production';
export type ServerEnv = {
  appEnv: AppEnv;
  supabaseUrl: string;
  supabaseSecretKey: string;
  paystackSecretKey: string | null;
  jobsSecret: string;
  siteUrl: string;
  /** Paystack needs an email; customers may skip it. Their receipts go to this inbox, plus-addressed. */
  receiptFallbackEmail: string;
  /** Owner alert emails via Resend (NFR-O1); null locally, where alerts go to the log. */
  alerts: { apiKey: string; to: string; from: string } | null;
  /** The delivery company adapter for 'provider' mode; null until one is connected (phase 4 D1). */
  deliveryProvider: 'mock' | null;
  /** 'fake' answers addresses offline (local only); otherwise OpenStreetMap Nominatim. */
  geocoder: 'nominatim' | 'fake';
  /** Search-engine ownership tokens (FR-44); null until the owner adds them. */
  siteVerification: { google: string | null; bing: string | null };
  /**
   * Showcase deploy without Paystack (owner-approved 2026-12-06): the fake checkout runs on a
   * deployed preview. Never in production.
   */
  demo: boolean;
};

const schema = z.object({
  APP_ENV: z.enum(['local', 'preview', 'production'], { error: 'APP_ENV must be local, preview or production' }),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  SUPABASE_SECRET_KEY: z.string().min(1),
  PAYSTACK_SECRET_KEY: z.string().optional(),
  JOBS_SECRET: z.string().min(32, 'JOBS_SECRET must be at least 32 characters'),
  SITE_URL: z.string().url().optional(),
  RECEIPT_FALLBACK_EMAIL: z.email().optional(),
  RESEND_API_KEY: z.string().optional(),
  ALERT_EMAIL_TO: z.email().optional(),
  ALERT_EMAIL_FROM: z.string().optional(),
  DELIVERY_PROVIDER: z.enum(['mock']).optional(),
  GEOCODER: z.enum(['nominatim', 'fake']).optional(),
  DEMO_MODE: z.enum(['1', '']).optional(),
  /** Set by Vercel on every deploy (host only, no scheme). */
  VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
  GOOGLE_SITE_VERIFICATION: z.string().optional(),
  BING_SITE_VERIFICATION: z.string().optional(),
});

/** Pure: validates raw env values (spec NFR-S4, E21). Throws with a readable message. */
export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  const r = schema.safeParse(raw);
  if (!r.success) {
    const fields = r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid server environment: ${fields}`);
  }
  const e = r.data;
  const key = e.PAYSTACK_SECRET_KEY?.trim() || null;
  const prod = e.APP_ENV === 'production';
  // The fake Paystack (no key) is allowed only on a developer's machine. Preview shares the live
  // database, so a fake there would let anyone forge payments.
  const demo = e.DEMO_MODE === '1';
  if (prod && demo) throw new Error('DEMO_MODE is not allowed in production');
  if (e.APP_ENV !== 'local' && !key && !demo) throw new Error(`PAYSTACK_SECRET_KEY is required when APP_ENV is ${e.APP_ENV}`);
  if (key?.startsWith('sk_live_') && !prod) throw new Error('A live Paystack key is not allowed outside production');
  if (key?.startsWith('sk_test_') && prod) throw new Error('A test Paystack key is not allowed in production');
  if (prod && !e.SITE_URL) throw new Error('SITE_URL is required in production');
  if (prod && !e.RECEIPT_FALLBACK_EMAIL) throw new Error('RECEIPT_FALLBACK_EMAIL (an inbox the kitchen owns) is required in production');
  const alerts = e.RESEND_API_KEY && e.ALERT_EMAIL_TO && e.ALERT_EMAIL_FROM ? { apiKey: e.RESEND_API_KEY, to: e.ALERT_EMAIL_TO, from: e.ALERT_EMAIL_FROM } : null;
  if (prod && !alerts) throw new Error('RESEND_API_KEY, ALERT_EMAIL_TO and ALERT_EMAIL_FROM are required in production (owner alerts)');
  // The mock delivery company would "deliver" real orders that no rider ever collects.
  if (prod && e.DELIVERY_PROVIDER === 'mock') throw new Error('DELIVERY_PROVIDER=mock is not allowed in production');
  return {
    appEnv: e.APP_ENV,
    supabaseUrl: e.NEXT_PUBLIC_SUPABASE_URL,
    supabaseSecretKey: e.SUPABASE_SECRET_KEY,
    paystackSecretKey: key,
    jobsSecret: e.JOBS_SECRET,
    siteUrl: (e.SITE_URL ?? (e.VERCEL_PROJECT_PRODUCTION_URL ? `https://${e.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')).replace(/\/+$/, ''),
    receiptFallbackEmail: e.RECEIPT_FALLBACK_EMAIL ?? 'orders@example.com',
    alerts,
    deliveryProvider: e.DELIVERY_PROVIDER ?? null,
    geocoder: e.GEOCODER === 'fake' && e.APP_ENV === 'local' ? 'fake' : 'nominatim',
    siteVerification: { google: e.GOOGLE_SITE_VERIFICATION ?? null, bing: e.BING_SITE_VERIFICATION ?? null },
    demo,
  };
}

let cached: ServerEnv | null = null;
/** Validated server environment, parsed once per process. Server-only. */
export function serverEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
