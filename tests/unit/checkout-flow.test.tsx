// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CartProvider } from '@/components/cart/cart-provider';
import { CheckoutFlow } from '@/components/checkout/checkout-flow';
import type { MenuItem } from '@/server/catalog/types';

const ef: MenuItem = { id: '11111111-1111-4111-8111-111111111111', slug: 'egg-and-fish-moinmoin', name: 'Egg & Fish', description: null, priceKobo: 90000, imagePath: null, isAvailable: true, isFeatured: true, badge: null, sortOrder: 0 };
const breakdown = (total: number) => ({
  subtotalKobo: 180000, deliveryFeeKobo: 0, processingFeeKobo: total - 180000, totalKobo: total,
  lines: [{ itemId: ef.id, name: 'Egg & Fish', unitPriceKobo: 90000, quantity: 2, lineTotalKobo: 180000 }],
});
const preview = vi.fn(async () => ({ ok: true as const, breakdown: breakdown(182843) }));

function ui(options: ('pickup' | 'delivery')[] = ['pickup']) {
  return render(
    <CartProvider maxQtyPerItem={20} fulfillmentOptions={options}>
      <CheckoutFlow menu={[ef]} isOpen closedMessage={null} kitchenAddress="E9/341 Olaogun, Old Ife Road, Ibadan" kitchenPhone="+2349059445993" prepMinutes={15} preview={preview} />
    </CartProvider>,
  );
}
async function toReview() {
  await screen.findByLabelText('Full name');
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Adebola Ogunleye' } });
  fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '0905 944 5993' } });
  fireEvent.click(screen.getByRole('button', { name: 'Review order' }));
  return screen.findByRole('button', { name: /^Pay / });
}

beforeEach(() => {
  localStorage.setItem('fk-cart', JSON.stringify({ lines: { [ef.id]: 2 }, fulfillment: 'pickup' }));
  sessionStorage.clear();
  preview.mockClear();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('CheckoutFlow', () => {
  test('an invalid phone blocks Review and shows the error under the field', async () => {
    ui();
    await screen.findByLabelText('Full name');
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Adebola' } });
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '12345' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review order' }));
    expect(await screen.findByText(/Enter a Nigerian phone number/)).toBeTruthy();
    expect(screen.getByLabelText('Phone number').getAttribute('aria-invalid')).toBe('true');
    expect(preview).not.toHaveBeenCalled();
  });

  test('the review step states the exact amount on the pay button', async () => {
    ui();
    const pay = await toReview();
    expect(pay.textContent).toBe('Pay ₦1,828.43');
    expect(screen.getByText('Payment processing (Paystack)')).toBeTruthy();
  });

  test('a double tap on Pay sends one request', async () => {
    let resolve!: (r: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>((r) => (resolve = r)));
    vi.stubGlobal('fetch', fetchMock);
    ui();
    const pay = await toReview();
    fireEvent.click(pay);
    fireEvent.click(pay);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body).toMatchObject({ expectedTotalKobo: 182843, fulfillment: 'pickup', items: [{ id: ef.id, qty: 2 }] });
    await act(async () => resolve(new Response(JSON.stringify({ ok: false, error: 'RATE_LIMITED', retryAfterSec: 30 }), { status: 429 })));
  });

  test('PRICE_CHANGED shows both totals and lets the customer pay the new one', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: false, error: 'PRICE_CHANGED', breakdown: breakdown(193000) }), { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);
    ui();
    fireEvent.click(await toReview());
    expect(await screen.findByText('₦1,828.43')).toBeTruthy();
    expect(screen.getAllByText('₦1,930').length).toBeGreaterThan(0);
    const payNew = screen.getByRole('button', { name: 'Pay ₦1,930' });
    fireEvent.click(payNew);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const second = JSON.parse((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body as string);
    expect(second.expectedTotalKobo).toBe(193000);
  });

  test('with delivery switched off, only pickup is offered', async () => {
    ui(['pickup']);
    await screen.findByLabelText('Full name');
    expect(screen.queryByRole('radio', { name: 'Delivery' })).toBeNull();
    expect(screen.getByText('E9/341 Olaogun, Old Ife Road, Ibadan')).toBeTruthy();
  });
});
