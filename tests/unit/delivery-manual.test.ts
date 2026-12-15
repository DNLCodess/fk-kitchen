import { expect, test } from 'vitest';
import { FatalError, OutOfAreaError } from '@/server/delivery/errors';
import { ManualDeliveryProvider } from '@/server/delivery/manual';
import { runDeliveryContract } from './delivery-contract';

const KITCHEN = { lat: 7.3878, lng: 3.8964 };
const BANDS = [
  { upToKm: 3, feeKobo: 100000 },
  { upToKm: 6, feeKobo: 150000 },
  { upToKm: 10, feeKobo: 200000 },
];
const make = (bands = BANDS) => new ManualDeliveryProvider({ kitchen: KITCHEN, bands, radiusKm: 10, prepBufferMin: 15 });
const at = (km: number) => ({ lat: KITCHEN.lat + km / 111.195, lng: KITCHEN.lng, address: `${km} km north` });
const quote = (km: number, p = make()) => p.getQuote({ pickup: KITCHEN, dropoff: at(km), items: [] });

runDeliveryContract('manual', make, { kitchen: KITCHEN });

test('bands price by straight-line distance', async () => {
  expect((await quote(2)).feeKobo).toBe(100000);
  expect((await quote(5)).feeKobo).toBe(150000);
  expect((await quote(9.9)).feeKobo).toBe(200000);
});

test('beyond the last band or the radius is out of area', async () => {
  await expect(quote(12)).rejects.toBeInstanceOf(OutOfAreaError);
  await expect(quote(8, make([{ upToKm: 6, feeKobo: 150000 }]))).rejects.toBeInstanceOf(OutOfAreaError);
});

test('ETA is prep buffer + 10 + 4 min per started km', async () => {
  expect((await quote(5)).etaMin).toBe(15 + 10 + Math.ceil(5 * 4));
});

test('no bands set is a clear owner-facing error', async () => {
  const err = await quote(2, make([])).catch((e) => e);
  expect(err).toBeInstanceOf(FatalError);
  expect((err as FatalError).reason).toBe('No delivery prices set');
});

test('manual bookings are the kitchen rider: ref manual:<order ref>, no webhooks', async () => {
  const p = make();
  const b = await p.book({ quote: await quote(2, p), orderRef: 'FK-MMMM', sender: { name: 'K', phone: '+2349059445993' }, recipient: { name: 'C', phone: '+2348000000000' } });
  expect(b.providerRef).toBe('manual:FK-MMMM');
  expect(p.capabilities.webhooks).toBe(false);
  await expect(p.parseWebhook(new Request('http://x', { method: 'POST', body: '{}' }))).rejects.toBeInstanceOf(FatalError);
});
