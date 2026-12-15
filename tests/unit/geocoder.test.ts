import { expect, test, vi } from 'vitest';
import { FakeGeocoder, NominatimGeocoder } from '@/server/geo/geocoder';
import { RetryableError } from '@/server/delivery/errors';

test('Nominatim is asked once, bounded to Ibadan, with a generic client name', async () => {
  const fetchFn = vi.fn(async () => Response.json([{ lat: '7.4352', lon: '3.9133' }]));
  const p = await new NominatimGeocoder(fetchFn as unknown as typeof fetch).search('12 Bodija Road');
  expect(p).toEqual({ lat: 7.4352, lng: 3.9133 });
  const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
  const u = new URL(url);
  expect(u.origin + u.pathname).toBe('https://nominatim.openstreetmap.org/search');
  expect(Object.fromEntries(u.searchParams)).toEqual({ format: 'jsonv2', limit: '1', countrycodes: 'ng', viewbox: '3.75,7.55,4.1,7.2', bounded: '1', q: '12 Bodija Road' });
  expect(new Headers(init.headers).get('user-agent')).toBe('FKKitchen-Ordering/1.0');
  expect(init.signal).toBeInstanceOf(AbortSignal);
});

test('no match is null; a network failure is retryable', async () => {
  expect(await new NominatimGeocoder((async () => Response.json([])) as unknown as typeof fetch).search('nowhere')).toBeNull();
  const down = new NominatimGeocoder((async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch);
  await expect(down.search('x')).rejects.toBeInstanceOf(RetryableError);
});

test('the fake answers from its map, with an optional fallback', async () => {
  const g = new FakeGeocoder({ 'bodija market': { lat: 7.43, lng: 3.91 } });
  expect(await g.search('Bodija Market')).toEqual({ lat: 7.43, lng: 3.91 });
  expect(await g.search('elsewhere')).toBeNull();
  expect(await new FakeGeocoder({}, { lat: 7.4, lng: 3.9 }).search('anything')).toEqual({ lat: 7.4, lng: 3.9 });
});
