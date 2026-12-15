// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { render } from '@testing-library/react';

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
  return import('@/app/(public)/menu/page');
}
afterEach(() => vi.unstubAllEnvs());

describe('menu page', () => {
  test('canonical points at /menu', async () => {
    const mod = await load();
    expect(mod.metadata.alternates?.canonical).toBe('/menu');
  });

  test('renders exactly one h1 and a JSON-LD script, even with an empty menu', async () => {
    const { MenuContent } = await load();
    const { container } = render(<MenuContent menu={[]} />);
    expect(container.querySelectorAll('h1').length).toBe(1);
    expect(container.querySelector('script[type="application/ld+json"]')).not.toBeNull();
  });
});
