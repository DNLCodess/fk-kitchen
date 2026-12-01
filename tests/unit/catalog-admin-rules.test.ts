import { describe, expect, test } from 'vitest';
import { canUnfeature, menuSlug, validatePhoto } from '@/server/admin/catalog-rules';
import { seoDescription, seoTitle } from '@/server/catalog/seo';

describe('catalog rules', () => {
  test('slug is generated from the name with the -moinmoin suffix', () => {
    expect(menuSlug('Egg & Fish')).toBe('egg-and-fish-moinmoin');
    expect(menuSlug('  Smoked Fish  ')).toBe('smoked-fish-moinmoin');
    expect(menuSlug('Beef moinmoin')).toBe('beef-moinmoin');
  });
  test('the only featured item cannot be un-featured', () => {
    expect(canUnfeature('a', ['a'])).toBe(false);
    expect(canUnfeature('a', ['a', 'b'])).toBe(true);
    expect(canUnfeature('c', ['a'])).toBe(true);
  });
  test('photos: jpeg/png/webp up to 4 MB', () => {
    expect(validatePhoto({ type: 'image/jpeg', size: 4 * 1024 * 1024 })).toBeNull();
    expect(validatePhoto({ type: 'image/png', size: 4 * 1024 * 1024 + 1 })).toMatch(/4 MB/);
    expect(validatePhoto({ type: 'image/gif', size: 1000 })).toMatch(/JPEG, PNG or WebP/);
  });
});

describe('SEO fallbacks (FR-43)', () => {
  const item = { name: 'Egg & Fish', description: 'Both fillings in one wrap', priceKobo: 90000, seoTitle: null, seoDescription: null };
  test('generated when the owner leaves them empty', () => {
    expect(seoTitle(item)).toBe('Egg & Fish moinmoin, ₦900');
    expect(seoDescription(item)).toBe('Egg & Fish moinmoin from FK Kitchen, Old Ife Road, Ibadan. Both fillings in one wrap. Order for delivery or pickup.');
  });
  test('the owner\'s own text wins', () => {
    expect(seoTitle({ ...item, seoTitle: 'Best egg moinmoin in Ibadan' })).toBe('Best egg moinmoin in Ibadan');
    expect(seoDescription({ ...item, seoDescription: 'Hot and fresh.' })).toBe('Hot and fresh.');
  });
});
