import type { Fulfillment, OrderStatus } from '@/server/orders/state-machine';

export type NextAction = { to: OrderStatus; label: 'Start packing' | 'Ready' | 'Handed over' };

/** The one big button on an order card (mockup: one obvious next step per order). */
export function nextAction(o: { status: OrderStatus; fulfillment: Fulfillment }): NextAction | null {
  switch (o.status) {
    case 'paid':
      return { to: 'preparing', label: 'Start packing' };
    case 'preparing':
      return { to: 'ready', label: 'Ready' };
    case 'ready':
      // Delivery hand-off to a rider is phase 4.
      return o.fulfillment === 'pickup' ? { to: 'picked_up', label: 'Handed over' } : null;
    default:
      return null;
  }
}
