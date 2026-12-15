import { expect, test } from 'vitest';
import { haversineKm, inServiceArea } from '@/server/delivery/distance';

const DUGBE = { lat: 7.3878, lng: 3.8964 };
const BODIJA = { lat: 7.4352, lng: 3.9133 };

test('Dugbe to Bodija is 4–6 km', () => {
  const km = haversineKm(DUGBE, BODIJA);
  expect(km).toBeGreaterThan(4);
  expect(km).toBeLessThan(6);
});

test('Lagos is outside the service area', () => {
  expect(inServiceArea({ lat: 6.5244, lng: 3.3792 }, DUGBE, 500)).toBe(false);
});

test('a point 11 km away is outside a 10 km radius, 5 km inside', () => {
  const eleven = { lat: DUGBE.lat + 11 / 111.2, lng: DUGBE.lng };
  expect(inServiceArea(eleven, DUGBE, 10)).toBe(false);
  expect(inServiceArea(BODIJA, DUGBE, 10)).toBe(true);
});
