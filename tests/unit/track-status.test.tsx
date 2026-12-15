// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { TrackStatus } from '@/components/tracking/track-status';
import type { TrackingView } from '@/server/tracking/view-model';

const view = (over: Partial<TrackingView> = {}): TrackingView => ({
  ref: 'FK-4M8D', status: 'pending_payment', paymentState: 'awaiting', fulfillment: 'pickup',
  createdAt: '2026-12-01T10:00:00Z', paidAt: null,
  items: [{ name: 'Egg & Fish', qty: 2, lineTotalKobo: 180000 }],
  breakdown: { subtotalKobo: 180000, deliveryFeeKobo: 0, processingFeeKobo: 2843, totalKobo: 182843 },
  timeline: [{ status: 'pending_payment', at: '2026-12-01T10:00:00Z' }],
  kitchenPhone: '+2349059445993', authorizationUrl: 'https://checkout.paystack.com/x', delivery: null, actionRequired: null, ...over,
});
afterEach(cleanup);

describe('TrackStatus', () => {
  test('awaiting payment offers Check payment and honest copy for someone who may have just paid', () => {
    render(<TrackStatus token="t" initial={view()} check={async () => view()} />);
    expect(screen.getByRole('button', { name: 'Check payment' })).toBeTruthy();
    expect(screen.getByText(/If you've already paid/)).toBeTruthy();
    expect(screen.queryByText(/Nothing has been charged yet/)).toBeNull();
  });

  test('awaiting payment offers Resume payment, not the transfer button', () => {
    render(<TrackStatus token="t" initial={view()} />);
    expect(screen.getByRole('link', { name: 'Resume payment' }).getAttribute('href')).toBe('https://checkout.paystack.com/x');
    expect(screen.queryByRole('button', { name: "I've sent the money" })).toBeNull();
  });
  test('a pending bank transfer shows "I\'ve sent the money"', () => {
    render(<TrackStatus token="t" initial={view({ paymentState: 'pending_bank' })} />);
    expect(screen.getByRole('button', { name: "I've sent the money" })).toBeTruthy();
    expect(screen.getByText(/Waiting for your bank to confirm/)).toBeTruthy();
    expect(screen.getByRole('timer').textContent).toMatch(/^\d+:\d\d$/);
  });
  test('paid shows the receipt total and no payment buttons', () => {
    render(<TrackStatus token="t" initial={view({ status: 'paid', paymentState: 'paid' })} />);
    expect(screen.getByText('₦1,828.43')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Resume payment' })).toBeNull();
    expect(screen.queryByRole('button', { name: "I've sent the money" })).toBeNull();
  });
  test('expired explains and offers WhatsApp', () => {
    render(<TrackStatus token="t" initial={view({ status: 'expired', paymentState: 'expired' })} />);
    expect(screen.getByRole('link', { name: /WhatsApp/ }).getAttribute('href')).toContain('wa.me/2349059445993');
  });
});
