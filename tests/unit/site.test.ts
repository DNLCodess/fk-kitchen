import { afterEach, describe, expect, test, vi } from 'vitest';

const base = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_x',
  JOBS_SECRET: 'a'.repeat(32),
  APP_ENV: 'local',
};

async function load(siteUrl: string) {
  vi.resetModules();
  for (const [k, v] of Object.entries(base)) vi.stubEnv(k, v);
  vi.stubEnv('SITE_URL', siteUrl);
  return import('@/lib/site');
}
afterEach(() => vi.unstubAllEnvs());

describe('absoluteUrl', () => {
  test('joins a leading-slash path to the site URL', async () => {
    const { absoluteUrl } = await load('https://fk.example');
    expect(absoluteUrl('/menu')).toBe('https://fk.example/menu');
  });

  test('joins a path without a leading slash', async () => {
    const { absoluteUrl } = await load('https://fk.example');
    expect(absoluteUrl('menu')).toBe('https://fk.example/menu');
  });

  test('the root path has no trailing slash', async () => {
    const { absoluteUrl } = await load('https://fk.example');
    expect(absoluteUrl('/')).toBe('https://fk.example');
  });

  test('never emits a double slash except after the scheme', async () => {
    const { absoluteUrl } = await load('https://fk.example');
    const url = absoluteUrl('/menu/egg-moinmoin');
    expect(url.slice('https://'.length)).not.toContain('//');
  });
});

describe('BUSINESS', () => {
  test('carries the fixed brand name and tagline', async () => {
    const { BUSINESS } = await load('https://fk.example');
    expect(BUSINESS.name).toBe('FK Kitchen');
    expect(BUSINESS.tagline).toBe('Moinmoin Alakowe');
  });
});
