// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

// The real map (Leaflet) needs a browser; this stand-in "drops the pin" with a button.
vi.mock('@/components/maps/lazy-pin-map', () => ({
  LazyPinMap: ({ center, onPin }: { center: { lat: number; lng: number }; onPin: (p: { lat: number; lng: number }) => void }) => (
    <button type="button" data-center={`${center.lat},${center.lng}`} onClick={() => onPin({ lat: 7.44, lng: 3.92 })}>
      Map
    </button>
  ),
}));
import { DeliveryStep } from '@/components/checkout/delivery-step';

const KITCHEN = { lat: 7.3878, lng: 3.8964 };
afterEach(cleanup);

function setup(over: Partial<Parameters<typeof DeliveryStep>[0]> = {}) {
  const props = {
    kitchen: KITCHEN,
    locate: vi.fn(async () => ({ ok: true as const, point: { lat: 7.4352, lng: 3.9133 } })),
    quote: vi.fn(async () => ({ ok: true as const, quoteId: 'q1', feeKobo: 80000, etaMin: 32, expiresAt: '2026-12-01T12:00:00Z' })),
    onQuoted: vi.fn(),
    onPickup: vi.fn(),
    pickupAvailable: true,
    ...over,
  };
  render(<DeliveryStep {...props} />);
  return props;
}
async function findOnMap(address = '12 Bodija Road') {
  fireEvent.change(screen.getByLabelText('Delivery address'), { target: { value: address } });
  fireEvent.click(screen.getByRole('button', { name: 'Find on map' }));
  return screen.findByRole('button', { name: 'Map' });
}

test('confirming the pin requests a quote with the pin and address', async () => {
  const p = setup();
  const map = await findOnMap();
  expect(map.getAttribute('data-center')).toBe('7.4352,3.9133');
  fireEvent.click(map); // customer moves the pin to their door
  fireEvent.change(screen.getByLabelText('Rider notes (landmark)'), { target: { value: 'Opposite the mosque' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm pin' }));
  await waitFor(() => expect(p.quote).toHaveBeenCalledWith({ address: '12 Bodija Road', lat: 7.44, lng: 3.92 }));
  expect(await screen.findByText('Delivery ₦800 · about 32 min')).toBeTruthy();
  expect(p.onQuoted).toHaveBeenCalledWith({ quoteId: 'q1', feeKobo: 80000, etaMin: 32, address: '12 Bodija Road', notes: 'Opposite the mosque' });
});

test('out of area offers pickup', async () => {
  const p = setup({ quote: vi.fn(async () => ({ ok: false as const, error: 'OUT_OF_AREA' as const })) });
  await findOnMap();
  fireEvent.click(screen.getByRole('button', { name: 'Confirm pin' }));
  expect(await screen.findByText(/We don't deliver there yet/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Switch to pickup' }));
  expect(p.onPickup).toHaveBeenCalled();
  expect(p.onQuoted).not.toHaveBeenCalled();
});

test('an address that cannot be found opens the map at the kitchen with a hint', async () => {
  setup({ locate: vi.fn(async () => ({ ok: false as const, error: 'INVALID_ADDRESS' as const })) });
  const map = await findOnMap('Somewhere unknown');
  expect(map.getAttribute('data-center')).toBe(`${KITCHEN.lat},${KITCHEN.lng}`);
  expect(screen.getByText("We couldn't find that. Move the pin to your door.")).toBeTruthy();
  // No pin yet: nothing to confirm until the customer taps the map.
  expect((screen.getByRole('button', { name: 'Confirm pin' }) as HTMLButtonElement).disabled).toBe(true);
});

test('changing the address after a quote clears the price', async () => {
  const p = setup();
  fireEvent.click(await findOnMap());
  fireEvent.click(screen.getByRole('button', { name: 'Confirm pin' }));
  await screen.findByText('Delivery ₦800 · about 32 min');
  fireEvent.change(screen.getByLabelText('Delivery address'), { target: { value: '13 Bodija Road' } });
  expect(p.onQuoted).toHaveBeenLastCalledWith(null);
});
