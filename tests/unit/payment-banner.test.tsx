// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

const path = vi.hoisted(() => ({ current: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => path.current }));
import { PaymentInProgressBanner } from '@/components/payment/payment-in-progress';
import { clearPending, readPending, savePending } from '@/components/payment/storage';
import type { PaymentState, TrackingView } from '@/server/tracking/view-model';

const token = 't'.repeat(43);
const view = (paymentState: PaymentState): TrackingView => ({
  ref: 'FK-4M8D', status: paymentState === 'paid' ? 'paid' : paymentState === 'expired' ? 'expired' : 'pending_payment', paymentState,
  fulfillment: 'pickup', createdAt: '', paidAt: null, items: [], breakdown: { subtotalKobo: 0, deliveryFeeKobo: 0, processingFeeKobo: 0, totalKobo: 0 },
  timeline: [], kitchenPhone: '+2349059445993', authorizationUrl: paymentState === 'awaiting' ? 'https://checkout.paystack.com/x' : null, delivery: null, actionRequired: null,
});
afterEach(() => {
  cleanup();
  clearPending();
  path.current = '/';
});

describe('PaymentInProgressBanner', () => {
  test('awaiting: offers Check payment and Resume payment', async () => {
    savePending({ ref: 'FK-4M8D', token, authorizationUrl: 'https://checkout.paystack.com/x', at: Date.now() });
    render(<PaymentInProgressBanner status={vi.fn(async () => view('awaiting'))} check={vi.fn(async () => view('awaiting'))} />);
    expect(await screen.findByText(/Payment in progress for order FK-4M8D/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Check payment' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Resume payment' }).getAttribute('href')).toBe('https://checkout.paystack.com/x');
  });

  test('can be hidden without forgetting the payment', async () => {
    savePending({ ref: 'FK-4M8D', token, authorizationUrl: 'x', at: Date.now() });
    render(<PaymentInProgressBanner status={vi.fn(async () => view('awaiting'))} check={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Hide' }));
    expect(screen.queryByText(/Payment in progress/)).toBeNull();
    expect(readPending()).not.toBeNull();
  });

  test('paid: clears the entry and links to tracking', async () => {
    savePending({ ref: 'FK-4M8D', token, authorizationUrl: 'x', at: Date.now() });
    render(<PaymentInProgressBanner status={vi.fn(async () => view('paid'))} check={vi.fn()} />);
    expect(await screen.findByText(/Order FK-4M8D is paid/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Track it' }).getAttribute('href')).toBe(`/track/${token}`);
    expect(readPending()).toBeNull();
  });

  test('expired: renders nothing and clears the entry', async () => {
    savePending({ ref: 'FK-4M8D', token, authorizationUrl: 'x', at: Date.now() });
    const status = vi.fn(async () => view('expired'));
    const { container } = render(<PaymentInProgressBanner status={status} check={vi.fn()} />);
    await waitFor(() => expect(status).toHaveBeenCalled());
    await waitFor(() => expect(readPending()).toBeNull());
    expect(container.textContent).toBe('');
  });

  test('no entry: renders nothing and makes no request', () => {
    const status = vi.fn();
    const { container } = render(<PaymentInProgressBanner status={status} check={vi.fn()} />);
    expect(container.textContent).toBe('');
    expect(status).not.toHaveBeenCalled();
  });

  test.each(['/checkout', `/track/${'t'.repeat(43)}`])('stays out of the way on %s, which shows its own payment state', (p) => {
    path.current = p;
    savePending({ ref: 'FK-4M8D', token, authorizationUrl: 'x', at: Date.now() });
    const status = vi.fn(async () => view('awaiting'));
    const { container } = render(<PaymentInProgressBanner status={status} check={vi.fn()} />);
    expect(container.textContent).toBe('');
    expect(status).not.toHaveBeenCalled();
  });
});
