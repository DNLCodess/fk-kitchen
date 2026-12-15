import { describe, expect, test, vi } from 'vitest';
import { parsePost, getAllPosts } from '@/server/blog/posts';

describe('parsePost', () => {
  test('reads title, description and date from frontmatter', () => {
    const raw = `---\ntitle: 'How moinmoin is made'\ndescription: 'A look at leaves'\ndate: '2026-12-01'\n---\n\nBody here.`;
    expect(parsePost(raw, 'how-moinmoin-is-made')).toEqual({
      slug: 'how-moinmoin-is-made',
      title: 'How moinmoin is made',
      description: 'A look at leaves',
      date: '2026-12-01',
    });
  });

  test('throws when a required frontmatter field is missing', () => {
    const raw = `---\ndescription: 'no title'\ndate: '2026-12-01'\n---\nBody.`;
    expect(() => parsePost(raw, 'broken')).toThrow(/title/);
  });
});

describe('getAllPosts', () => {
  test('returns the starter articles newest-first with required fields', () => {
    const posts = getAllPosts();
    expect(posts.length).toBeGreaterThanOrEqual(3);
    for (const p of posts) {
      expect(p.title.length).toBeGreaterThan(0);
      expect(p.description.length).toBeGreaterThan(0);
      expect(p.slug.length).toBeGreaterThan(0);
    }
    const dates = posts.map((p) => p.date);
    expect([...dates].sort((a, b) => (a < b ? 1 : -1))).toEqual(dates);
  });
});

describe('blogJsonLd', () => {
  test('lists each post as a Blog with an absolute url', async () => {
    vi.resetModules();
    const base = {
      NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co',
      SUPABASE_SECRET_KEY: 'sb_secret_x',
      JOBS_SECRET: 'a'.repeat(32),
      APP_ENV: 'local',
      SITE_URL: 'https://fk.example',
    };
    for (const [k, v] of Object.entries(base)) vi.stubEnv(k, v);
    const { blogJsonLd } = await import('@/server/seo/jsonld');
    const { getAllPosts: all } = await import('@/server/blog/posts');
    const posts = all();
    const out = blogJsonLd(posts);
    expect(out['@type']).toBe('Blog');
    const items = out.blogPost as Array<Record<string, unknown>>;
    expect(items.length).toBe(posts.length);
    expect(String(items[0].url)).toMatch(/^https:\/\/fk\.example\/blog\//);
    vi.unstubAllEnvs();
  });
});
