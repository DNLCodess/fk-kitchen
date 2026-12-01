import { expect, test } from 'vitest';
import { computeRefundAmount } from '@/server/payments/refund-amount';

const order = { totalKobo: 274113, processingFeeKobo: 4113 };

test.each([
  ['customer', 0, 270000],
  ['kitchen', 0, 274113],
  ['provider', 0, 274113],
  ['kitchen', 100000, 174113],
  ['customer', 270000, 0],
  ['kitchen', 274113, 0],
] as const)('fault %s with %i already refunded → %i', (fault, already, expected) => {
  expect(computeRefundAmount(order, fault, already)).toBe(expected);
});
