import { describe, expect, test } from 'vitest';
import { priceCart } from '@/server/checkout/price-cart';
import type { MenuItem } from '@/server/catalog/types';

const item = (id: string, priceKobo: number, extra: Partial<MenuItem> = {}): MenuItem => ({
  id,
  slug: id,
  name: id,
  description: null,
  priceKobo,
  imagePath: null,
  isAvailable: true,
  isFeatured: false,
  badge: null,
  sortOrder: 0,
  ...extra,
});
const menu = [
  item('egg-and-fish', 90000, { name: 'Egg & Fish' }),
  item('fish', 50000, { name: 'Fish' }),
  item('chicken', 100000, { name: 'Chicken' }),
  item('beef', 60000, { name: 'Beef', isAvailable: false }),
];
const limits = { maxQtyPerItem: 20, maxItemsPerOrder: 50 };

describe('priceCart', () => {
  test('prices lines from the menu', () => {
    const r = priceCart(
      [
        { itemId: 'egg-and-fish', quantity: 2 },
        { itemId: 'fish', quantity: 1 },
      ],
      menu,
      limits,
    );
    expect(r).toEqual({
      ok: true,
      subtotalKobo: 230000,
      lines: [
        { itemId: 'egg-and-fish', name: 'Egg & Fish', unitPriceKobo: 90000, quantity: 2, lineTotalKobo: 180000 },
        { itemId: 'fish', name: 'Fish', unitPriceKobo: 50000, quantity: 1, lineTotalKobo: 50000 },
      ],
    });
  });

  test('merges duplicate items', () => {
    const r = priceCart(
      [
        { itemId: 'fish', quantity: 1 },
        { itemId: 'fish', quantity: 2 },
      ],
      menu,
      limits,
    );
    expect(r.ok && r.lines).toEqual([
      { itemId: 'fish', name: 'Fish', unitPriceKobo: 50000, quantity: 3, lineTotalKobo: 150000 },
    ]);
  });

  test.each([[0], [-1], [2.5]])('rejects quantity %s', (q) => {
    expect(priceCart([{ itemId: 'fish', quantity: q }], menu, limits)).toEqual({ ok: false, error: 'INVALID_CART' });
  });

  test('rejects an empty cart and unknown items', () => {
    expect(priceCart([], menu, limits)).toEqual({ ok: false, error: 'INVALID_CART' });
    expect(priceCart([{ itemId: 'nope', quantity: 1 }], menu, limits)).toEqual({ ok: false, error: 'INVALID_CART' });
  });

  test('reports sold-out items', () => {
    expect(priceCart([{ itemId: 'beef', quantity: 1 }], menu, limits)).toEqual({
      ok: false,
      error: 'ITEM_UNAVAILABLE',
      itemIds: ['beef'],
    });
  });

  test('enforces per-item and per-order caps', () => {
    expect(priceCart([{ itemId: 'fish', quantity: 21 }], menu, limits)).toEqual({
      ok: false,
      error: 'LIMIT_EXCEEDED',
      limit: 'per_item',
    });
    expect(
      priceCart(
        [
          { itemId: 'fish', quantity: 20 },
          { itemId: 'chicken', quantity: 20 },
          { itemId: 'egg-and-fish', quantity: 20 },
        ],
        menu,
        limits,
      ),
    ).toEqual({ ok: false, error: 'LIMIT_EXCEEDED', limit: 'per_order' });
  });
});
