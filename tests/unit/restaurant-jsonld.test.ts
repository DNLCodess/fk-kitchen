import { afterEach, describe, expect, test, vi } from 'vitest';
import type { StoreSettings } from '@/server/catalog/types';

const base = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_x',
  JOBS_SECRET: 'a'.repeat(32),
  APP_ENV: 'local',
  SITE_URL: 'https://fk.example',
};

async function load() {
  vi.resetModules();
  for (const [k, v] of Object.entries(base)) vi.stubEnv(k, v);
  return import('@/server/seo/jsonld');
}
afterEach(() => vi.unstubAllEnvs());

const settings = (over: Partial<StoreSettings> = {}) =>
  ({
    kitchenAddress: 'E9/341 Olaogun, Old Ife Road, Ibadan',
    kitchenPhone: '+2349059445993',
    kitchenLat: 7.4,
    kitchenLng: 3.9,
    openTime: '09:00',
    closeTime: '17:00',
    ...over,
  }) as unknown as StoreSettings;

describe('restaurantJsonLd', () => {
  test('describes the business as both a Restaurant and a LocalBusiness', async () => {
    const { restaurantJsonLd } = await load();
    const out = restaurantJsonLd(settings());
    expect(out['@context']).toBe('https://schema.org');
    expect(out['@type']).toEqual(['Restaurant', 'LocalBusiness']);
    expect(out.telephone).toBe('+2349059445993');
  });

  test('states the opening hours from settings', async () => {
    const { restaurantJsonLd } = await load();
    const spec = restaurantJsonLd(settings()).openingHoursSpecification as Record<string, unknown>;
    expect(spec.opens).toBe('09:00');
    expect(spec.closes).toBe('17:00');
  });

  test('includes geo when the kitchen pin is set', async () => {
    const { restaurantJsonLd } = await load();
    const geo = restaurantJsonLd(settings()).geo as Record<string, unknown>;
    expect(geo.latitude).toBe(7.4);
    expect(geo.longitude).toBe(3.9);
  });

  test('omits geo entirely when the pin is missing', async () => {
    const { restaurantJsonLd } = await load();
    const out = restaurantJsonLd(settings({ kitchenLat: null, kitchenLng: null }));
    expect('geo' in out).toBe(false);
  });

  test('uses the provided price range', async () => {
    const { restaurantJsonLd } = await load();
    const out = restaurantJsonLd(settings(), { priceRange: 'A-B' });
    expect(out.priceRange).toBe('A-B');
  });
});
