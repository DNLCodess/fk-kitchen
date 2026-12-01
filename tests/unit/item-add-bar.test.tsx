// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { CartProvider } from '@/components/cart/cart-provider';
import { ItemAddBar } from '@/components/menu/item-add-bar';
import type { MenuItem } from '@/server/catalog/types';

const ef: MenuItem = {
  id: 'ef', slug: 'egg-and-fish', name: 'Egg & Fish', description: null, priceKobo: 90000,
  imagePath: null, isAvailable: true, isFeatured: true, badge: null, sortOrder: 0,
};
const ui = (max = 20) => (
  <CartProvider maxQtyPerItem={max}>
    <ItemAddBar item={ef} menu={[ef]} canOrder closedMessage="" />
  </CartProvider>
);

afterEach(() => { cleanup(); localStorage.clear(); });

describe('ItemAddBar', () => {
  test('decrease is disabled at quantity 1', () => {
    render(ui());
    expect((screen.getByRole('button', { name: 'Decrease Egg & Fish' }) as HTMLButtonElement).disabled).toBe(true);
  });

  test('after adding 2, a View cart action shows the cart total', () => {
    render(ui());
    fireEvent.click(screen.getByRole('button', { name: 'Increase Egg & Fish' }));
    fireEvent.click(screen.getByRole('button', { name: /Add to cart/ }));
    expect(screen.getByRole('button', { name: /View cart.*₦1,800/ })).toBeTruthy();
  });

  test('when the cart already holds the maximum, it says so instead of "Added"', () => {
    localStorage.setItem('fk-cart', JSON.stringify({ lines: { ef: 2 }, fulfillment: 'delivery' }));
    render(ui(2));
    fireEvent.click(screen.getByRole('button', { name: /Add to cart/ }));
    expect(screen.getByRole('status').textContent).toContain('most you can order');
  });
});
