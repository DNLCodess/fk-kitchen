// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CartProvider } from '@/components/cart/cart-provider';
import { CheckoutFlow } from '@/components/checkout/checkout-flow';
import { clearPending, readPending, savePending } from '@/components/payment/storage';
import type { MenuItem } from '@/server/catalog/types';

const ef: MenuItem = { id: '11111111-1111-4111-8111-111111111111', slug: 'egg-and-fish-moinmoin', name: 'Egg & Fish', description: null, priceKobo: 90000, imagePath: null, isAvailable: true, isFeatured: true, badge: null, sortOrder: 0 };
const breakdown = (total: number) => ({
  subtotalKobo: 180000, deliveryFeeKobo: 0, processingFeeKobo: total - 180000, totalKobo: total,
  lines: [{ itemId: ef.id, name: 'Egg & Fish', unitPriceKobo: 90000, quantity: 2, lineTotalKobo: 180000 }],
});
const preview = vi.fn(async () => ({ ok: true as const, breakdown: breakdown(182843) }));

function ui(options: ('pickup' | 'delivery')[] = ['pickup'], onRedirect = vi.fn()) {
  return render(
    <CartProvider maxQtyPerItem={20} fulfillmentOptions={options}>
      <CheckoutFlow menu={[ef]} isOpen closedMessage={null} kitchenAddress="E9/341 Olaogun, Old Ife Road, Ibadan" kitchenPhone="+2349059445993" prepMinutes={15} preview={preview} onRedirect={onRedirect} />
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
  clearPending();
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
    // Announced to screen readers, and focus moves to the first field to fix.
    expect(screen.getByRole('alert').textContent).toMatch(/Enter a Nigerian phone number/);
    expect(document.activeElement).toBe(screen.getByLabelText('Phone number'));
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
    const opening = await screen.findByRole('button', { name: 'Opening Paystack…' });
    expect((opening as HTMLButtonElement).disabled).toBe(true);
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

  test('a successful Pay remembers the order on the device before leaving for Paystack', async () => {
    const token = 'k'.repeat(43);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, orderRef: 'FK-4M8D', trackingToken: token, authorizationUrl: 'https://checkout.paystack.com/abc' }))));
    const onRedirect = vi.fn();
    ui(['pickup'], onRedirect);
    fireEvent.click(await toReview());
    await waitFor(() => expect(onRedirect).toHaveBeenCalledWith('https://checkout.paystack.com/abc', expect.anything()));
    expect(readPending()).toMatchObject({ ref: 'FK-4M8D', token, authorizationUrl: 'https://checkout.paystack.com/abc' });
  });

  test('warns before a new payment while another is in progress', async () => {
    savePending({ ref: 'FK-9H2P', token: 'p'.repeat(43), authorizationUrl: 'x', at: Date.now() });
    ui();
    expect(await screen.findByText(/payment in progress for FK-9H2P/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Check payment' }).getAttribute('href')).toBe(`/track/${'p'.repeat(43)}`);
    fireEvent.click(screen.getByRole('button', { name: 'Start a new order' }));
    expect(await screen.findByLabelText('Full name')).toBeTruthy();
    expect(readPending()).toBeNull();
  });

  test('while Paystack is still starting from an earlier tap, it retries with the same key', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: false, error: 'PAYMENT_STARTING' }), { status: 409 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, orderRef: 'FK-4M8D', trackingToken: null, authorizationUrl: 'https://checkout.paystack.com/abc' })));
    vi.stubGlobal('fetch', fetchMock);
    const onRedirect = vi.fn();
    ui(['pickup'], onRedirect);
    fireEvent.click(await toReview());
    await waitFor(() => expect(onRedirect).toHaveBeenCalledWith('https://checkout.paystack.com/abc', expect.anything()), { timeout: 5000 });
    const keys = fetchMock.mock.calls.map((c) => JSON.parse((c as [string, RequestInit])[1].body as string).idempotencyKey);
    expect(keys[0]).toBe(keys[1]);
  }, 10_000);

  test('a stale attempt key is replaced and Pay is retried once with a new key', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: false, error: 'ATTEMPT_STALE' }), { status: 409 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, orderRef: 'FK-NEW1', trackingToken: 'n'.repeat(43), authorizationUrl: 'https://checkout.paystack.com/new' })));
    vi.stubGlobal('fetch', fetchMock);
    const onRedirect = vi.fn();
    ui(['pickup'], onRedirect);
    fireEvent.click(await toReview());
    await waitFor(() => expect(onRedirect).toHaveBeenCalledWith('https://checkout.paystack.com/new', expect.anything()));
    const keys = fetchMock.mock.calls.map((c) => JSON.parse((c as [string, RequestInit])[1].body as string).idempotencyKey);
    expect(keys[0]).not.toBe(keys[1]);
  });

  test('"Start a new order" also forgets the saved attempt key', async () => {
    sessionStorage.setItem('fk-checkout-attempt', JSON.stringify({ key: 'old', sig: 'x' }));
    savePending({ ref: 'FK-9H2P', token: 'p'.repeat(43), authorizationUrl: 'x', at: Date.now() });
    ui();
    fireEvent.click(await screen.findByRole('button', { name: 'Start a new order' }));
    expect(sessionStorage.getItem('fk-checkout-attempt')).toBeNull();
  });
});
