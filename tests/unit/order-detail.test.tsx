// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { OrderDetailView } from '@/components/admin/order-detail';
import type { OrderDetail } from '@/server/admin/orders';

const detail = (over: Partial<OrderDetail> = {}): OrderDetail => ({
  id: 'o1', ref: 'FK-4M8D', status: 'paid', version: 1, fulfillment: 'pickup', createdAt: '2026-12-01T10:00:00Z', paidAt: '2026-12-01T10:01:00Z',
  items: [{ name: 'Egg & Fish', qty: 3 }], totalKobo: 274113, customerName: 'Adebola', customerPhone: '+2349059445993',
  attention: null, attentionNote: null, delivery: null, dropoff: null, trackingUrl: null, email: null, processingFeeKobo: 4113,
  events: [{ to: 'pending_payment', at: '2026-12-01T10:00:00Z', actor: 'customer' }, { to: 'paid', at: '2026-12-01T10:01:00Z', actor: 'paystack:webhook' }],
  payment: { status: 'success', channel: 'card', paidAt: '2026-12-01T10:01:00Z', reference: 'FK-4M8D-ABC123' }, refunds: [], ...over,
});
afterEach(cleanup);

test('the big bottom button is the next step and calls advance with it', () => {
  const onAdvance = vi.fn();
  render(<OrderDetailView order={detail()} onAdvance={onAdvance} />);
  const big = screen.getByRole('button', { name: 'Start packing' });
  expect(big.className).toMatch(/h-14/); // ≥48px tap target (owner UI rule)
  fireEvent.click(big);
  expect(onAdvance).toHaveBeenCalledWith('preparing', 1);
});

test('call and WhatsApp the customer about this order', () => {
  render(<OrderDetailView order={detail()} onAdvance={vi.fn()} />);
  expect(screen.getByRole('link', { name: 'Call' }).getAttribute('href')).toBe('tel:+2349059445993');
  expect(screen.getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).toContain(encodeURIComponent('FK-4M8D'));
});

test('a finished order has no next-step button', () => {
  render(<OrderDetailView order={detail({ status: 'picked_up' })} onAdvance={vi.fn()} />);
  expect(screen.queryByRole('button', { name: /Start packing|Ready|Handed over/ })).toBeNull();
});

test('shows the payment and the full history in plain words', () => {
  render(<OrderDetailView order={detail()} onAdvance={vi.fn()} />);
  expect(screen.getByText('Paid by card')).toBeTruthy();
  const history = screen.getByRole('region', { name: 'History' });
  expect(history.textContent).toMatch(/Order placed/);
  expect(history.textContent).toMatch(/Paid/);
});

test('a flagged order can be dismissed, and a late payment can be cooked', () => {
  const onResolve = vi.fn();
  const { unmount } = render(<OrderDetailView order={detail({ attention: 'late_payment', attentionNote: 'Paid after it expired.' })} onAdvance={vi.fn()} onResolve={onResolve} />);
  fireEvent.click(screen.getByRole('button', { name: 'Cook it' }));
  expect(onResolve).toHaveBeenCalledWith('cook');
  unmount();
  render(<OrderDetailView order={detail({ attention: 'dispute', attentionNote: 'Disputed.' })} onAdvance={vi.fn()} onResolve={onResolve} />);
  expect(screen.queryByRole('button', { name: 'Cook it' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Mark as handled' }));
  expect(onResolve).toHaveBeenCalledWith('dismiss');
});

test('a cancelled order with money left to refund offers Refund', () => {
  render(<OrderDetailView order={detail({ status: 'cancelled', refunds: [] })} onAdvance={vi.fn()} />);
  expect(screen.getByRole('link', { name: 'Refund' }).getAttribute('href')).toBe('/admin/orders/o1/refund');
});

test('a fully refunded order does not offer Refund', () => {
  render(<OrderDetailView order={detail({ status: 'cancelled', refunds: [{ amountKobo: 274113, status: 'processed', fault: 'kitchen', createdAt: 'x' }] })} onAdvance={vi.fn()} />);
  expect(screen.queryByRole('link', { name: 'Refund' })).toBeNull();
});
