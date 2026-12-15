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
  const s = await import('@/app/sitemap');
  const r = await import('@/app/robots');
  return { buildSitemap: s.buildSitemap, robots: r.default };
}
afterEach(() => vi.unstubAllEnvs());

const item = (slug: string): MenuItem =>
  ({ id: slug, slug, name: slug, description: null, priceKobo: 1000, imagePath: null, isAvailable: true, isFeatured: false, badge: null, sortOrder: 1 }) as MenuItem;
const post = (slug: string) => ({ slug, title: 't', description: 'd', date: '2026-12-01' });

describe('sitemap', () => {
  test('lists static pages, menu items and posts as absolute urls', async () => {
    const { buildSitemap } = await load();
    const urls = buildSitemap([item('egg')], [post('a')]).map((e) => e.url);
    for (const u of ['/', '/menu', '/about', '/delivery', '/faq', '/contact', '/blog', '/menu/egg', '/blog/a']) {
      expect(urls, u).toContain(`https://fk.example${u === '/' ? '' : u}`);
    }
    expect(urls.every((u) => u.startsWith('https://fk.example'))).toBe(true);
  });

  test('excludes checkout, track and admin', async () => {
    const { buildSitemap } = await load();
    const urls = buildSitemap([], []).map((e) => e.url);
    expect(urls.some((u) => /\/(checkout|track|admin)/.test(u))).toBe(false);
  });

  test('still lists the static pages with an empty menu', async () => {
    const { buildSitemap } = await load();
    expect(buildSitemap([], []).length).toBe(7);
  });
});

describe('robots', () => {
  test('disallows checkout, track and admin and points at the sitemap', async () => {
    const { robots } = await load();
    const r = robots();
    const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rules?.disallow).toEqual(['/checkout', '/track', '/admin']);
    expect(r.sitemap).toBe('https://fk.example/sitemap.xml');
  });
});
