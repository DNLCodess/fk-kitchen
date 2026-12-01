import { describe, expect, test } from 'vitest';
import { EMPTY_CART, addItem, cartCount, cartLines, cartSubtotal, parseCart, setFulfillment, setQty, wouldExceedOrderCap } from '@/lib/cart';

const menu = [
  { id: 'egg-and-fish', priceKobo: 90000 },
  { id: 'chicken', priceKobo: 100000 },
];

describe('cart', () => {
  test('adding twice gives quantity 2', () => {
    expect(addItem(addItem(EMPTY_CART, 'egg-and-fish'), 'egg-and-fish').lines).toEqual({ 'egg-and-fish': 2 });
  });
  test('setting quantity 0 removes the line', () => {
    expect(setQty(addItem(EMPTY_CART, 'chicken'), 'chicken', 0).lines).toEqual({});
  });
  test('adding stops at the per-item cap', () => {
    let c = EMPTY_CART;
    for (let i = 0; i < 25; i++) c = addItem(c, 'chicken', 20);
    expect(c.lines.chicken).toBe(20);
  });
  test('counts items and prices the subtotal from the menu', () => {
    const c = setQty(setQty(EMPTY_CART, 'egg-and-fish', 2), 'chicken', 1);
    expect(cartCount(c)).toBe(3);
    expect(cartSubtotal(c, menu)).toBe(280000);
  });
  test('ignores unknown items in the subtotal', () => {
    expect(cartSubtotal(setQty(EMPTY_CART, 'gone', 3), menu)).toBe(0);
  });
  test('remembers delivery or pickup', () => {
    expect(EMPTY_CART.fulfillment).toBe('delivery');
    expect(setFulfillment(EMPTY_CART, 'pickup').fulfillment).toBe('pickup');
  });
  test('parses stored carts defensively', () => {
    expect(parseCart('{"lines":{"chicken":2},"fulfillment":"pickup"}')).toEqual({ lines: { chicken: 2 }, fulfillment: 'pickup' });
    expect(parseCart('not json')).toEqual(EMPTY_CART);
    expect(parseCart('{"lines":{"chicken":-4,"x":2.5,"y":"3"},"fulfillment":"teleport"}')).toEqual(EMPTY_CART);
    expect(parseCart(null)).toEqual(EMPTY_CART);
  });
});

describe('cart against the live menu (sold-out or removed items)', () => {
  const live = [
    { id: 'egg-and-fish', priceKobo: 90000, isAvailable: true },
    { id: 'chicken', priceKobo: 100000, isAvailable: false },
  ];
  const c = setQty(setQty(setQty(EMPTY_CART, 'egg-and-fish', 2), 'chicken', 1), 'removed-item', 3);

  test('only orderable items are counted and priced', () => {
    expect(cartCount(c, live)).toBe(2);
    expect(cartSubtotal(c, live)).toBe(180000);
  });

  test('cartLines splits orderable and unavailable lines and drops removed items', () => {
    expect(cartLines(c, live)).toEqual({
      orderable: [{ id: 'egg-and-fish', quantity: 2 }],
      unavailable: [{ id: 'chicken', quantity: 1 }],
    });
  });
});

describe('per-order cap (FR-5)', () => {
  test('adding past the order cap is refused', () => {
    let c = setQty(EMPTY_CART, 'chicken', 20);
    c = setQty(c, 'egg-and-fish', 20);
    c = setQty(c, 'fish', 10);
    expect(cartCount(c)).toBe(50);
    expect(addItem(c, 'beef', 20, 50)).toBe(c);
  });
  test('setQty clamps so the order never exceeds the cap', () => {
    const c = setQty(setQty(EMPTY_CART, 'chicken', 45), 'fish', 10, 50);
    expect(c.lines.fish).toBe(5);
  });
  test('wouldExceedOrderCap reports when an add is blocked', () => {
    const full = setQty(EMPTY_CART, 'chicken', 50);
    expect(wouldExceedOrderCap(full, 50)).toBe(true);
    expect(wouldExceedOrderCap(setQty(EMPTY_CART, 'chicken', 49), 50)).toBe(false);
  });
});
