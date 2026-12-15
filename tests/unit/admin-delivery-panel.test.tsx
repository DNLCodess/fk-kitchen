// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { AdminDeliveryPanel } from '@/components/admin/delivery-panel';

afterEach(cleanup);
const base = {
  delivery: { status: 'requested' as const, riderName: null, riderPhone: null, provider: 'mock', eta: null },
  dropoff: { address: '12 Bodija Road', lat: 7.4352, lng: 3.9133, notes: 'Blue gate' },
  trackingUrl: null,
};
const handlers = () => ({ onRetry: vi.fn(), onPickup: vi.fn(), onSendLink: vi.fn(), onRedeliver: vi.fn() });

test('booking failed shows Retry, Own rider and Pickup', () => {
  const h = handlers();
  render(<AdminDeliveryPanel {...base} attention="delivery_booking_failed" busy={false} {...h} />);
  fireEvent.click(screen.getByRole('button', { name: 'Retry booking' }));
  expect(h.onRetry).toHaveBeenCalledWith('provider');
  fireEvent.click(screen.getByRole('button', { name: 'Use my own rider' }));
  expect(h.onRetry).toHaveBeenCalledWith('manual');
  fireEvent.click(screen.getByRole('button', { name: 'Switch to pickup' }));
  expect(h.onPickup).toHaveBeenCalled();
});

test('price changed offers the WhatsApp link for the customer', () => {
  const h = handlers();
  render(<AdminDeliveryPanel {...base} attention="delivery_price_changed" busy={false} {...h} />);
  fireEvent.click(screen.getByRole('button', { name: 'Send link on WhatsApp' }));
  expect(h.onSendLink).toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Retry booking' })).toBeNull();
  // The owner can settle it by phone too (§11.4: call after 20 minutes).
  fireEvent.click(screen.getByRole('button', { name: 'Switch to pickup' }));
  expect(h.onPickup).toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Use my own rider' }));
  expect(h.onRetry).toHaveBeenCalledWith('manual');
});

test('a failed drop-off offers re-delivery', () => {
  const h = handlers();
  render(<AdminDeliveryPanel {...base} attention="delivery_failed" busy={false} {...h} />);
  fireEvent.click(screen.getByRole('button', { name: 'Re-deliver' }));
  expect(h.onRedeliver).toHaveBeenCalled();
});

test('shows the address with a map link, notes and the rider with tap-to-call', () => {
  render(<AdminDeliveryPanel {...base} delivery={{ ...base.delivery, status: 'rider_assigned', riderName: 'Tunde', riderPhone: '+2348011111111' }} attention={null} busy={false} {...handlers()} />);
  expect(screen.getByRole('link', { name: '12 Bodija Road (map)' }).getAttribute('href')).toBe('https://www.openstreetmap.org/?mlat=7.4352&mlon=3.9133#map=17/7.4352/3.9133');
  expect(screen.getByText('Blue gate')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Call rider Tunde' }).getAttribute('href')).toBe('tel:+2348011111111');
});
