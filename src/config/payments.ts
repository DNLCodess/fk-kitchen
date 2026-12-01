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
