import { expect, test } from 'vitest';
import { maxAttemptsFor, nextRunDelaySec } from '@/server/jobs/queue';

test('process_paystack_event retries 1, 2, 5, 10, 30 minutes then dies', () => {
  expect([1, 2, 3, 4, 5].map((n) => nextRunDelaySec('process_paystack_event', n))).toEqual([60, 120, 300, 600, 1800]);
  expect(nextRunDelaySec('process_paystack_event', 6)).toBeNull();
  expect(maxAttemptsFor('process_paystack_event')).toBe(6);
});

test('other jobs retry 1, 5, 15 minutes then die', () => {
  expect([1, 2, 3].map((n) => nextRunDelaySec('expire_orders', n))).toEqual([60, 300, 900]);
  expect(nextRunDelaySec('expire_orders', 4)).toBeNull();
  expect(nextRunDelaySec('some_unknown_type', 1)).toBe(60);
});
