// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

vi.mock('@/components/maps/lazy-pin-map', () => ({
  LazyPinMap: ({ onPin }: { onPin: (p: { lat: number; lng: number }) => void }) => (
    <button type="button" onClick={() => onPin({ lat: 7.39, lng: 3.9 })}>
      Map
    </button>
  ),
}));
import { DeliverySettings } from '@/components/admin/delivery-settings';

afterEach(cleanup);
const initial = { deliveryEnabled: false, deliveryMode: 'manual' as const, kitchenLat: 7.3878, kitchenLng: 3.8964, bands: [{ upToKm: 3, feeKobo: 100000 }] };

test('the delivery switch saves in one tap', async () => {
  const onToggle = vi.fn(async () => ({ ok: true }));
  render(<DeliverySettings initial={initial} companyConnected={false} onToggle={onToggle} onSave={vi.fn()} />);
  const sw = screen.getByRole('switch', { name: 'Delivery' });
  expect(sw.className).toMatch(/\bh-12\b/);
  fireEvent.click(sw);
  await waitFor(() => expect(onToggle).toHaveBeenCalledWith(true));
  expect(sw.getAttribute('aria-checked')).toBe('true');
});

test('a refused switch flips back and says why', async () => {
  const onToggle = vi.fn(async () => ({ ok: false }));
  render(<DeliverySettings initial={{ ...initial, kitchenLat: null, kitchenLng: null }} companyConnected={false} onToggle={onToggle} onSave={vi.fn()} />);
  fireEvent.click(screen.getByRole('switch', { name: 'Delivery' }));
  expect(await screen.findByText('Set the kitchen pin and your delivery prices first, then switch delivery on.')).toBeTruthy();
  expect(screen.getByRole('switch', { name: 'Delivery' }).getAttribute('aria-checked')).toBe('false');
});

test('company mode with no company connected says so', () => {
  render(<DeliverySettings initial={{ ...initial, deliveryMode: 'provider' }} companyConnected={false} onToggle={vi.fn()} onSave={vi.fn()} />);
  expect(screen.getByText('No delivery company connected yet. Use your own rider, or keep delivery off.')).toBeTruthy();
});

test('saving sends the pin and the prices in kobo', async () => {
  const onSave = vi.fn(async () => ({ ok: true }));
  render(<DeliverySettings initial={initial} companyConnected={false} onToggle={vi.fn()} onSave={onSave} />);
  fireEvent.click(screen.getByRole('button', { name: 'Map' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add a distance band' }));
  fireEvent.change(screen.getByLabelText('Band 2 up to (km)'), { target: { value: '6' } });
  fireEvent.change(screen.getByLabelText('Band 2 price (₦)'), { target: { value: '1500' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save delivery settings' }));
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith({
      deliveryMode: 'manual',
      kitchenLat: 7.39,
      kitchenLng: 3.9,
      manualDeliveryBands: [
        { upToKm: 3, feeKobo: 100000 },
        { upToKm: 6, feeKobo: 150000 },
      ],
    }),
  );
});
