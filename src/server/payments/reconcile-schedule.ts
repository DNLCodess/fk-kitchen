import { RECONCILE_STEPS_MIN } from '@/config/payments';

const MIN = 60_000;

/**
 * Should reconciliation ask Paystack about this order now? (spec §10.2)
 * - at ages 2, 5, 10 and 30 minutes (one check per step),
 * - once more at expiry if not checked since,
 * - and every minute while Paystack says the payment is still in progress (FR-14 grace).
 */
export function isVerifyDue(
  order: { createdAt: Date; expiresAt: Date },
  payment: { status: string; verifyCount: number; lastVerifiedAt: Date | null },
  now: Date,
): boolean {
  const last = payment.lastVerifiedAt;
  if (payment.status === 'pending') return !last || now.getTime() - last.getTime() >= MIN;

  const step = RECONCILE_STEPS_MIN[payment.verifyCount];
  if (step !== undefined && now.getTime() - order.createdAt.getTime() >= step * MIN) return true;

  return now >= order.expiresAt && (!last || last < order.expiresAt);
}
