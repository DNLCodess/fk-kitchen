import { afterEach, expect, test } from 'vitest';
import { NoCapacityError, PriceChangedError, RetryableError } from '@/server/delivery/errors';
import { MockDeliveryProvider } from '@/server/delivery/mock';
import { runDeliveryContract } from './delivery-contract';

const KITCHEN = { lat: 7.3878, lng: 3.8964 };
const make = () => new MockDeliveryProvider({ kitchen: KITCHEN, radiusKm: 10 });
const near = { lat: 7.4, lng: 3.9, address: '1 Test Street' };
const people = { sender: { name: 'K', phone: '+2349059445993' }, recipient: { name: 'C', phone: '+2348000000000' } };
afterEach(() => MockDeliveryProvider.reset());

runDeliveryContract('mock', make, { kitchen: KITCHEN });

test('the mock prices ₦500 plus ₦150 per started km', async () => {
  const q = await make().getQuote({ pickup: KITCHEN, dropoff: near, items: [] });
  expect(q.feeKobo).toBe(50000 + 15000 * 2); // ≈1.6 km → 2 started km
});

test('booking the same order ref twice returns one booking', async () => {
  const p = make();
  const quote = await p.getQuote({ pickup: KITCHEN, dropoff: near, items: [] });
  const a = await p.book({ quote, orderRef: 'FK-AAAA', ...people });
  const b = await make().book({ quote, orderRef: 'FK-AAAA', ...people });
  expect(b.providerRef).toBe(a.providerRef);
  expect(MockDeliveryProvider.rides()).toHaveLength(1);
});

test('a scripted timeout still books, so a retry must find it', async () => {
  const p = make();
  const quote = await p.getQuote({ pickup: KITCHEN, dropoff: near, items: [] });
  p.script({ book: 'timeout' });
  await expect(p.book({ quote, orderRef: 'FK-BBBB', ...people })).rejects.toBeInstanceOf(RetryableError);
  expect(await p.findBooking('FK-BBBB')).not.toBeNull();
});

test('a scripted price rise is thrown once, then booking is normal', async () => {
  const p = make();
  const quote = await p.getQuote({ pickup: KITCHEN, dropoff: near, items: [] });
  p.script({ book: { feeKobo: quote.feeKobo + 30000 } });
  const err = await p.book({ quote, orderRef: 'FK-CCCC', ...people }).catch((e) => e);
  expect(err).toBeInstanceOf(PriceChangedError);
  expect((err as PriceChangedError).newFeeKobo).toBe(quote.feeKobo + 30000);
  expect((await p.book({ quote, orderRef: 'FK-CCCC', ...people })).bookedFeeKobo).toBe(quote.feeKobo);
});

test('a scripted error is thrown by the next call of that kind only', async () => {
  const p = make();
  p.script({ getQuote: new NoCapacityError('no riders') });
  await expect(p.getQuote({ pickup: KITCHEN, dropoff: near, items: [] })).rejects.toBeInstanceOf(NoCapacityError);
  await expect(p.getQuote({ pickup: KITCHEN, dropoff: near, items: [] })).resolves.toBeTruthy();
});

test('a signed webhook parses into updates; a bad signature is rejected', async () => {
  const p = make();
  const body = JSON.stringify({ eventId: 'evt_1', providerRef: 'mock_x', status: 'rider_assigned', rider: { name: 'Tunde', phone: '+2348011111111' }, at: '2026-12-01T10:00:00Z' });
  const ok = new Request('http://x/api/webhooks/delivery/mock', { method: 'POST', body, headers: { 'x-mock-signature': p.sign(body) } });
  const parsed = await p.parseWebhook(ok);
  expect(parsed.eventKey).toBe('evt_1');
  expect(parsed.updates[0]).toMatchObject({ providerRef: 'mock_x', status: 'rider_assigned', rider: { name: 'Tunde', phone: '+2348011111111' } });
  const bad = new Request('http://x', { method: 'POST', body, headers: { 'x-mock-signature': 'nope' } });
  await expect(p.parseWebhook(bad)).rejects.toThrow();
});
