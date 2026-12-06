// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { DeliveryPanel } from '@/components/tracking/delivery-panel';

afterEach(cleanup);
const change = { kind: 'delivery_price_changed' as const, fromKobo: 80000, toKobo: 95000, topUpKobo: 15229, refundKobo: 250000, pickupAllowed: true };

test('a price change offers three stacked choices with the amounts', () => {
  const onTopUp = vi.fn();
  const onChoice = vi.fn();
  render(<DeliveryPanel delivery={{ status: 'requested', rider: null, trackingUrl: null }} actionRequired={change} onTopUp={onTopUp} onChoice={onChoice} busy={false} />);
  expect(screen.getByText('Delivery price changed from ₦800 to ₦950.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Pay ₦152.29' }));
  expect(onTopUp).toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Switch to pickup' }));
  expect(onChoice).toHaveBeenCalledWith('pickup');
});

test('cancel asks once more, stating the refund', () => {
  const onChoice = vi.fn();
  render(<DeliveryPanel delivery={{ status: 'requested', rider: null, trackingUrl: null }} actionRequired={change} onTopUp={vi.fn()} onChoice={onChoice} busy={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel and refund' }));
  expect(onChoice).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Yes, cancel and refund ₦2,500' }));
  expect(onChoice).toHaveBeenCalledWith('refund');
});

test('a rider on the way shows their name, a call link and the tracking link', () => {
  render(<DeliveryPanel delivery={{ status: 'rider_assigned', rider: { name: 'Tunde', phone: '+2348011111111' }, trackingUrl: 'https://track.example/x' }} actionRequired={null} onTopUp={vi.fn()} onChoice={vi.fn()} busy={false} />);
  expect(screen.getByText('A rider is on the way to the kitchen')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Call Tunde' }).getAttribute('href')).toBe('tel:+2348011111111');
  expect(screen.getByRole('link', { name: 'Track the rider' }).getAttribute('href')).toBe('https://track.example/x');
});

test('a re-delivery after a failed drop-off says so and prices only the new delivery', () => {
  const redelivery = { kind: 'redelivery' as const, fromKobo: 80000, toKobo: 160000, topUpKobo: 81320, refundKobo: 250000, pickupAllowed: true };
  render(<DeliveryPanel delivery={{ status: 'requested', rider: null, trackingUrl: null }} actionRequired={redelivery} onTopUp={vi.fn()} onChoice={vi.fn()} busy={false} />);
  expect(screen.getByText("Your delivery didn't reach you. A new delivery costs ₦800.")).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Pay ₦813.20' })).toBeTruthy();
  expect(screen.getByText(/Pickup: collect your order from the kitchen\./)).toBeTruthy();
});

test('once the food has left with a rider, pickup is not offered', () => {
  render(<DeliveryPanel delivery={{ status: 'requested', rider: null, trackingUrl: null }} actionRequired={{ ...change, kind: 'redelivery', pickupAllowed: false }} onTopUp={vi.fn()} onChoice={vi.fn()} busy={false} />);
  expect(screen.queryByRole('button', { name: 'Switch to pickup' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Cancel and refund' })).toBeTruthy();
});
