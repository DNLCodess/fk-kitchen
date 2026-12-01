export type RefundFault = 'customer' | 'kitchen' | 'provider';

/**
 * Fault-based refund policy (FR-15): Paystack keeps its fee on refunds, so a customer-caused
 * refund is the total minus the processing fee; kitchen- or provider-caused is the full total.
 * Capped at whatever hasn't been refunded already.
 */
export function computeRefundAmount(
  order: { totalKobo: number; processingFeeKobo: number },
  fault: RefundFault,
  alreadyRefundedKobo: number,
): number {
  const policy = fault === 'customer' ? order.totalKobo - order.processingFeeKobo : order.totalKobo;
  const remaining = order.totalKobo - alreadyRefundedKobo;
  return Math.max(0, Math.min(policy - alreadyRefundedKobo, remaining));
}
