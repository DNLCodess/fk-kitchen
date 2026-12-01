import { PAYSTACK_LOCAL_FEES, type PaystackFeeConfig } from '@/config/payments';
import type { Kobo } from '@/lib/money';

const BPS = 10000;
const ceilDiv = (a: number, b: number) => Math.floor((a + b - 1) / b);

/** Fee Paystack deducts from a charge. Integer maths only. */
export function paystackFee(chargeKobo: Kobo, cfg: PaystackFeeConfig = PAYSTACK_LOCAL_FEES): Kobo {
  const flat = chargeKobo >= cfg.flatThresholdKobo ? cfg.flatKobo : 0;
  return Math.min(ceilDiv(chargeKobo * cfg.percentBps, BPS) + flat, cfg.capKobo);
}

/** Smallest charge such that the kitchen nets at least `baseKobo` after Paystack's fee. */
export function grossUp(
  baseKobo: Kobo,
  cfg: PaystackFeeConfig = PAYSTACK_LOCAL_FEES,
): { chargeKobo: Kobo; feeKobo: Kobo } {
  const keep = BPS - cfg.percentBps;
  let charge = ceilDiv(baseKobo * BPS, keep);
  if (charge >= cfg.flatThresholdKobo) charge = ceilDiv((baseKobo + cfg.flatKobo) * BPS, keep);
  if (charge - baseKobo > cfg.capKobo) charge = baseKobo + cfg.capKobo;
  return { chargeKobo: charge, feeKobo: charge - baseKobo };
}

export type Totals = {
  subtotalKobo: Kobo;
  deliveryFeeKobo: Kobo;
  processingFeeKobo: Kobo;
  totalKobo: Kobo;
};

export function computeTotals(subtotalKobo: Kobo, deliveryFeeKobo: Kobo): Totals {
  const { chargeKobo, feeKobo } = grossUp(subtotalKobo + deliveryFeeKobo);
  return { subtotalKobo, deliveryFeeKobo, processingFeeKobo: feeKobo, totalKobo: chargeKobo };
}
