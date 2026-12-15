import { afterEach, describe, expect, test, vi } from 'vitest';
import { getPost } from '@/server/blog/posts';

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

describe('articleJsonLd', () => {
  const post = { slug: 'how-moinmoin', title: 'How moinmoin is made', description: 'A look at leaves', date: '2026-12-10' };

  test('is an Article with the post headline, date and an absolute canonical', async () => {
    const { articleJsonLd } = await load();
    const out = articleJsonLd(post);
    expect(out['@type']).toBe('Article');
    expect(out.headline).toBe('How moinmoin is made');
    expect(out.datePublished).toBe('2026-12-10');
    expect(String(out.mainEntityOfPage)).toBe('https://fk.example/blog/how-moinmoin');
  });
});

describe('getPost', () => {
  test('returns null for an unknown slug (the page then 404s)', () => {
    expect(getPost('no-such-article')).toBeNull();
  });
});
