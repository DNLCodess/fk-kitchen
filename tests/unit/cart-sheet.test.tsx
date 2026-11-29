// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { CartProvider } from '@/components/cart/cart-provider';
import { CartPanel } from '@/components/cart/cart-panel';
import type { MenuItem } from '@/server/catalog/types';

const mk = (id: string, name: string, priceKobo: number): MenuItem => ({
  id, slug: id, name, description: null, priceKobo, imagePath: null, isAvailable: true, isFeatured: false, badge: null, sortOrder: 0,
});
const menu = [mk('ef', 'Egg & Fish', 90000), mk('ch', 'Chicken', 100000)];

beforeEach(() => localStorage.setItem('fk-cart', JSON.stringify({ lines: { ef: 2, ch: 1 }, fulfillment: 'pickup' })));
afterEach(() => { cleanup(); localStorage.clear(); });

describe('CartPanel', () => {
  test('lists lines with steppers, the subtotal, and the carried-in pickup choice', async () => {
    render(<CartProvider maxQtyPerItem={20}><CartPanel menu={menu} onBrowse={() => {}} /></CartProvider>);
    expect(await screen.findByText('Egg & Fish')).toBeTruthy();
    expect(screen.getByText('₦900 each')).toBeTruthy();
    expect(screen.getByText('₦2,800')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Pickup' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('link', { name: 'Go to checkout' }).getAttribute('href')).toBe('/checkout');
  });

  test('removing everything shows the empty state', async () => {
    let browsed = false;
    render(<CartProvider maxQtyPerItem={20}><CartPanel menu={menu} onBrowse={() => { browsed = true; }} /></CartProvider>);
    await screen.findByText('Egg & Fish');
    fireEvent.click(screen.getByRole('button', { name: 'Clear cart' }));
    expect(screen.getByText('Your cart is empty')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'See the menu' }));
    expect(browsed).toBe(true);
  });

  test('a line drops out when its quantity reaches zero', async () => {
    render(<CartProvider maxQtyPerItem={20}><CartPanel menu={menu} onBrowse={() => {}} /></CartProvider>);
    await screen.findByText('Chicken');
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Chicken' }));
    expect(screen.queryByText('Chicken')).toBeNull();
    expect(within(document.body).getByText('₦1,800')).toBeTruthy();
  });
});

describe('sold-out and removed items', () => {
  const soldOutMenu = [mk('ef', 'Egg & Fish', 90000), { ...mk('ch', 'Chicken', 100000), isAvailable: false }];

  test('a sold-out line is marked, has no stepper and is left out of the subtotal', async () => {
    render(<CartProvider maxQtyPerItem={20}><CartPanel menu={soldOutMenu} onBrowse={() => {}} /></CartProvider>);
    expect(await screen.findByText('Chicken')).toBeTruthy();
    expect(screen.getByText('Sold out today')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Increase Chicken' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Remove Chicken' })).toBeTruthy();
    expect(screen.getByText('₦1,800')).toBeTruthy();
  });

  test('the cart bar counts only orderable items', async () => {
    const { CartBar } = await import('@/components/cart/cart-bar');
    render(<CartProvider maxQtyPerItem={20}><CartBar menu={soldOutMenu} isOpen closedMessage="" /></CartProvider>);
    expect(await screen.findByText(/^2 items/)).toBeTruthy();
  });

  test('a cart holding only removed items shows the empty state', async () => {
    localStorage.setItem('fk-cart', JSON.stringify({ lines: { gone: 2 }, fulfillment: 'delivery' }));
    render(<CartProvider maxQtyPerItem={20}><CartPanel menu={menu} onBrowse={() => {}} /></CartProvider>);
    expect(await screen.findByText('Your cart is empty')).toBeTruthy();
  });
});
