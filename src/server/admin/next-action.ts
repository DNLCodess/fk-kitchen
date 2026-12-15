import type { Fulfillment, OrderStatus } from '@/server/orders/state-machine';

export type NextAction = { to: OrderStatus; label: 'Start packing' | 'Ready' | 'Handed over' | 'Rider left' | 'Delivered' };

/**
 * The one big button on an order card (mockup: one obvious next step per order). Deliveries by the
 * kitchen's own rider are moved by the owner; a delivery company's rider moves them (FR-19).
 */
export function nextAction(o: { status: OrderStatus; fulfillment: Fulfillment; delivery?: { provider: string } | null }): NextAction | null {
  const ownRider = o.fulfillment === 'delivery' && o.delivery?.provider === 'manual';
  switch (o.status) {
    case 'paid':
      return { to: 'preparing', label: 'Start packing' };
    case 'preparing':
      return { to: 'ready', label: 'Ready' };
    case 'ready':
      if (o.fulfillment === 'pickup') return { to: 'picked_up', label: 'Handed over' };
      return ownRider ? { to: 'out_for_delivery', label: 'Rider left' } : null;
    case 'out_for_delivery':
      return ownRider ? { to: 'delivered', label: 'Delivered' } : null;
    default:
      return null;
  }
}
