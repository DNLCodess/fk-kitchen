/** Paystack local-card fee schedule. Values in kobo / basis points (1.5% = 150 bps). */
export const PAYSTACK_LOCAL_FEES = {
  percentBps: 150,
  flatKobo: 10000,
  flatThresholdKobo: 250000,
  capKobo: 200000,
} as const;

export type PaystackFeeConfig = {
  percentBps: number;
  flatKobo: number;
  flatThresholdKobo: number;
  capKobo: number;
};

/** Unpaid orders expire this long after creation (spec FR-14). */
export const ORDER_TTL_MIN = 30;
/** While Paystack reports a payment as ongoing, hold the order up to this long in total. */
export const PENDING_GRACE_MIN = 90;
/** Reconciliation verifies pending orders at these ages (spec §10.2). */
export const RECONCILE_STEPS_MIN = [2, 5, 10, 30] as const;
export const PAYSTACK_TIMEOUT_MS = 10_000;
export const CURRENCY = 'NGN';
