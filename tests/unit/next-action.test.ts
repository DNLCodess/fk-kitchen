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

test.each([
  ['ready', 'manual', { to: 'out_for_delivery', label: 'Rider left' }],
  ['out_for_delivery', 'manual', { to: 'delivered', label: 'Delivered' }],
  ['ready', 'mock', null],
  ['out_for_delivery', 'mock', null],
] as const)('delivery by %s / %s rider → %j', (status, provider, expected) => {
  expect(nextAction({ status, fulfillment: 'delivery', delivery: { provider } })).toEqual(expected);
});
