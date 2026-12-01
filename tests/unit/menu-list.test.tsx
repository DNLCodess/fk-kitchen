// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { MenuList } from '@/components/admin/menu-list';

afterEach(cleanup);

test('sold-out switches are 48px tap targets (owner UI rule)', () => {
  render(<MenuList items={[{ id: 'a', slug: 'fish-moinmoin', name: 'Fish', description: null, priceKobo: 50000, imagePath: null, isAvailable: true, isFeatured: false, badge: null, sortOrder: 1 }]} setSoldOut={vi.fn()} />);
  expect(screen.getByRole('switch', { name: 'Fish available' }).className).toMatch(/\bh-12\b/);
});
