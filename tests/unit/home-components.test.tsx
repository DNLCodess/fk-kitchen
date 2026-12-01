// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { CartProvider } from '@/components/cart/cart-provider';
import { CartBar } from '@/components/cart/cart-bar';
import { MenuRow } from '@/components/menu/menu-row';
import { DeliveryPickupSwitch } from '@/components/home/delivery-pickup-switch';
import type { MenuItem } from '@/server/catalog/types';

const fish: MenuItem = {
  id: 'fish-id', slug: 'fish', name: 'Fish', description: 'Moinmoin with flaked fish', priceKobo: 50000,
  imagePath: null, isAvailable: true, isFeatured: false, badge: null, sortOrder: 1,
};
const menu = [fish];
const wrap = (ui: React.ReactNode, open = true) => render(
  <CartProvider maxQtyPerItem={20}><ul>{ui}</ul><CartBar menu={menu} isOpen={open} closedMessage="Ordering opens at 9am" /></CartProvider>,
);

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('MenuRow + CartBar', () => {
  test('adding an item shows the cart bar and swaps + for a stepper', () => {
    wrap(<MenuRow item={fish} canOrder />);
    expect(screen.queryByText(/View cart/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add Fish to cart' }));
    expect(screen.getByText('1 item')).toBeTruthy();
    expect(screen.getAllByText('₦500').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Increase Fish' }));
    expect(screen.getByText('2 items')).toBeTruthy();
    expect(screen.getByText('₦1,000')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Fish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Fish' }));
    expect(screen.getByRole('button', { name: 'Add Fish to cart' })).toBeTruthy();
  });

  test('the cart survives a reload', () => {
    const first = wrap(<MenuRow item={fish} canOrder />);
    fireEvent.click(screen.getByRole('button', { name: 'Add Fish to cart' }));
    first.unmount();
    cleanup();
    act(() => { wrap(<MenuRow item={fish} canOrder />); });
    expect(screen.getByText('1 item')).toBeTruthy();
  });

  test('sold-out items cannot be added', () => {
    wrap(<MenuRow item={{ ...fish, isAvailable: false }} canOrder />);
    expect(screen.getByText('Sold out today')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Add Fish to cart' }) as HTMLButtonElement).disabled).toBe(true);
  });

  test('when the shop is closed, add is disabled and the bar says when ordering opens', () => {
    wrap(<MenuRow item={fish} canOrder={false} />, false);
    expect((screen.getByRole('button', { name: 'Add Fish to cart' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Ordering opens at 9am')).toBeTruthy();
  });
});

describe('DeliveryPickupSwitch', () => {
  test('pickup shows the kitchen address and directions; delivery shows the address box', () => {
    render(
      <CartProvider maxQtyPerItem={20}>
        <DeliveryPickupSwitch kitchenAddress="E9/341 Olaogun, Old Ife Road, Ibadan" prepMinutes={15} />
      </CartProvider>,
    );
    expect(screen.getByLabelText('Your delivery address')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Pickup' }));
    expect(screen.getByText('E9/341 Olaogun, Old Ife Road, Ibadan')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Directions' }).getAttribute('href')).toContain('google.com/maps');
    expect(screen.getByText('Ready about 15 min after you pay')).toBeTruthy();
  });
});

describe('FulfillmentToggle keyboard', () => {
  test('behaves like a radio group: one tab stop, arrow keys switch', async () => {
    const { FulfillmentToggle } = await import('@/components/home/delivery-pickup-switch');
    render(<CartProvider maxQtyPerItem={20}><FulfillmentToggle /></CartProvider>);
    const delivery = screen.getByRole('radio', { name: 'Delivery' });
    const pickup = screen.getByRole('radio', { name: 'Pickup' });
    expect(delivery.getAttribute('tabindex')).toBe('0');
    expect(pickup.getAttribute('tabindex')).toBe('-1');
    fireEvent.keyDown(delivery, { key: 'ArrowRight' });
    expect(pickup.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(pickup);
    fireEvent.keyDown(pickup, { key: 'ArrowLeft' });
    expect(delivery.getAttribute('aria-checked')).toBe('true');
  });
});

describe('cart limits and fulfilment options', () => {
  test('hitting the order cap explains and offers WhatsApp', () => {
    render(
      <CartProvider maxQtyPerItem={20} maxItemsPerOrder={2} kitchenPhone="+2349059445993">
        <ul><MenuRow item={fish} canOrder /></ul>
      </CartProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add Fish to cart' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Fish' }));
    expect(screen.queryByText(/most we can take online/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Increase Fish' }));
    expect(screen.getByText(/most we can take online/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /WhatsApp/ }).getAttribute('href')).toContain('wa.me/2349059445993');
    // Sits above the cart bar at the bottom, so it never covers the payment banner at the top.
    expect(screen.getByText(/most we can take online/).closest('[role="status"]')!.className).toMatch(/bottom-/);
  });

  test('with delivery switched off, only Pickup is offered and the cart uses pickup', async () => {
    const { FulfillmentToggle } = await import('@/components/home/delivery-pickup-switch');
    const { useCart } = await import('@/components/cart/cart-provider');
    function Mode() {
      return <span data-testid="mode">{useCart().cart.fulfillment}</span>;
    }
    render(
      <CartProvider maxQtyPerItem={20} fulfillmentOptions={['pickup']}>
        <FulfillmentToggle />
        <Mode />
      </CartProvider>,
    );
    expect(screen.queryByRole('radio', { name: 'Delivery' })).toBeNull();
    expect(screen.getByText('Pickup')).toBeTruthy();
    expect(screen.getByTestId('mode').textContent).toBe('pickup');
  });
});
