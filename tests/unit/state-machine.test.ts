import { describe, expect, test } from 'vitest';
import { ORDER_STATUSES, canTransition, type OrderStatus } from '@/server/orders/state-machine';

const allowed: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ['paid', 'expired'],
  expired: ['paid'],
  paid: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['out_for_delivery', 'picked_up', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
  delivered: [],
  picked_up: [],
  cancelled: [],
};

describe('canTransition', () => {
  for (const fulfillment of ['delivery', 'pickup'] as const) {
    for (const from of ORDER_STATUSES) {
      for (const to of ORDER_STATUSES) {
        let expected = allowed[from].includes(to);
        if (from === 'ready' && to === 'out_for_delivery') expected = fulfillment === 'delivery';
        if (from === 'ready' && to === 'picked_up') expected = fulfillment === 'pickup';
        test(`${fulfillment}: ${from} → ${to} is ${expected ? 'allowed' : 'blocked'}`, () => {
          expect(canTransition(from, to, { fulfillment })).toBe(expected);
        });
      }
    }
  }

  test('a duplicate event (paid → paid) is never a valid transition', () => {
    expect(canTransition('paid', 'paid', { fulfillment: 'delivery' })).toBe(false);
  });
});
