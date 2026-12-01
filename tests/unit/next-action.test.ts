import { expect, test } from 'vitest';
import { nextAction } from '@/server/admin/next-action';

test.each([
  ['paid', 'pickup', { to: 'preparing', label: 'Start packing' }],
  ['preparing', 'pickup', { to: 'ready', label: 'Ready' }],
  ['ready', 'pickup', { to: 'picked_up', label: 'Handed over' }],
  ['ready', 'delivery', null],
  ['picked_up', 'pickup', null],
  ['cancelled', 'pickup', null],
  ['pending_payment', 'pickup', null],
] as const)('%s / %s → %j', (status, fulfillment, expected) => {
  expect(nextAction({ status, fulfillment })).toEqual(expected);
});
