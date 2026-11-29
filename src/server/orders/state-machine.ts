export const ORDER_STATUSES = [
  'pending_payment',
  'paid',
  'preparing',
  'ready',
  'out_for_delivery',
  'delivered',
  'picked_up',
  'cancelled',
  'expired',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type Fulfillment = 'delivery' | 'pickup';

/** Spec §8.1. The only source of truth for allowed order transitions. */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_payment: ['paid', 'expired'],
  expired: ['paid'], // late payment, flagged for owner review
  paid: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['out_for_delivery', 'picked_up', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
  delivered: [],
  picked_up: [],
  cancelled: [],
};

export function canTransition(
  from: OrderStatus,
  to: OrderStatus,
  ctx: { fulfillment: Fulfillment },
): boolean {
  if (!ORDER_TRANSITIONS[from].includes(to)) return false;
  if (from === 'ready' && to === 'out_for_delivery') return ctx.fulfillment === 'delivery';
  if (from === 'ready' && to === 'picked_up') return ctx.fulfillment === 'pickup';
  return true;
}
