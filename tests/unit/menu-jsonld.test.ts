import { afterEach, describe, expect, test, vi } from 'vitest';
import type { MenuItem } from '@/server/catalog/types';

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

const item = (over: Partial<MenuItem> = {}): MenuItem => ({
  id: 'egg-id',
  slug: 'egg-and-fish',
  name: 'Egg and fish',
  description: 'rich moinmoin',
  priceKobo: 150000,
  imagePath: 'https://cdn.example/egg.jpg',
  isAvailable: true,
  isFeatured: false,
  badge: null,
  sortOrder: 1,
  ...over,
});

describe('menuItemJsonLd', () => {
  test('is a MenuItem with an NGN offer priced in naira', async () => {
    const { menuItemJsonLd } = await load();
    const out = menuItemJsonLd(item());
    expect(out['@type']).toBe('MenuItem');
    const offer = out.offers as Record<string, unknown>;
    expect(offer.priceCurrency).toBe('NGN');
    expect(offer.price).toBe('1500.00');
    expect(String(offer.availability)).toMatch(/InStock$/);
  });

  test('a sold-out item offers SoldOut availability', async () => {
    const { menuItemJsonLd } = await load();
    const offer = menuItemJsonLd(item({ isAvailable: false })).offers as Record<string, unknown>;
    expect(String(offer.availability)).toMatch(/SoldOut$/);
  });

  test('a photoless item falls back to the default OG image', async () => {
    const { menuItemJsonLd } = await load();
    expect(String(menuItemJsonLd(item({ imagePath: null })).image)).toMatch(/\/opengraph-image$/);
  });

  test('an item with a photo uses the photo', async () => {
    const { menuItemJsonLd } = await load();
    expect(menuItemJsonLd(item()).image).toBe('https://cdn.example/egg.jpg');
  });
});

describe('menuJsonLd', () => {
  test('lists each item in a single section', async () => {
    const { menuJsonLd } = await load();
    const out = menuJsonLd([item(), item({ id: 'b', slug: 'b', name: 'B' })]);
    expect(out['@type']).toBe('Menu');
    const sections = out.hasMenuSection as Array<Record<string, unknown>>;
    expect((sections[0].hasMenuItem as unknown[]).length).toBe(2);
  });

  test('an empty menu is still a valid Menu with no items', async () => {
    const { menuJsonLd } = await load();
    const out = menuJsonLd([]);
    expect(out['@type']).toBe('Menu');
    const sections = out.hasMenuSection as Array<Record<string, unknown>>;
    expect((sections[0].hasMenuItem as unknown[]).length).toBe(0);
  });
});

describe('breadcrumbJsonLd', () => {
  test('numbers positions from 1 with absolute item urls', async () => {
    const { breadcrumbJsonLd } = await load();
    const out = breadcrumbJsonLd([
      { name: 'Menu', path: '/menu' },
      { name: 'Egg', path: '/menu/egg' },
    ]);
    expect(out['@type']).toBe('BreadcrumbList');
    const items = out.itemListElement as Array<Record<string, unknown>>;
    expect(items[0].position).toBe(1);
    expect(items[1].position).toBe(2);
    expect(String(items[0].item)).toBe('https://fk.example/menu');
  });
});
