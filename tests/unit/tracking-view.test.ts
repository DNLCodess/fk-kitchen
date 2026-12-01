import { describe, expect, test } from 'vitest';
import { paymentState } from '@/server/tracking/view-model';

describe('paymentState', () => {
  test.each([
    ['pending_payment', 'initialized', 'awaiting'],
    ['pending_payment', 'abandoned', 'awaiting'],
    ['pending_payment', 'pending', 'pending_bank'],
    ['pending_payment', 'failed', 'failed'],
    ['paid', 'success', 'paid'],
    ['preparing', 'success', 'paid'],
    ['picked_up', 'success', 'paid'],
    ['cancelled', 'success', 'paid'],
    ['expired', 'abandoned', 'expired'],
  ] as const)('order %s + payment %s → %s', (order, payment, expected) => {
    expect(paymentState(order, payment)).toBe(expected);
  });
});
