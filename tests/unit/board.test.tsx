// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { Board, type BoardDeps } from '@/components/admin/board';
import type { BoardOrder } from '@/server/admin/orders';

const o = (id: string, status: BoardOrder['status'], over: Partial<BoardOrder> = {}): BoardOrder => ({
  id, ref: `FK-${id.toUpperCase().padEnd(4, 'X').slice(0, 4)}`, status, version: 1, fulfillment: 'pickup', createdAt: '2026-12-01T10:00:00Z', paidAt: '2026-12-01T10:01:00Z',
  items: [{ name: 'Fish', qty: 2 }], totalKobo: 101523, customerName: 'Ade', customerPhone: '+2349059445993', attention: null, attentionNote: null, delivery: null, ...over,
});
const initial = { orders: [o('a', 'paid'), o('b', 'paid'), o('c', 'preparing'), o('d', 'ready')], doneToday: [], attention: [] };

function deps(over: Partial<BoardDeps> = {}) {
  let status: (s: 'live' | 'reconnecting' | 'offline') => void = () => {};
  const d: BoardDeps = {
    fetchBoard: vi.fn(async () => initial),
    subscribe: vi.fn((_onChange, onStatus) => {
      status = onStatus;
      onStatus('live');
      return () => {};
    }),
    advance: vi.fn(async () => ({ ok: true as const, version: 2 })),
    setAccepting: vi.fn(async () => ({ ok: true as const })),
    ...over,
  };
  return { d, setStatus: (s: 'live' | 'reconnecting' | 'offline') => act(() => status(s)) };
}
afterEach(cleanup);

test('chips count orders per status', () => {
  render(<Board initial={initial} accepting deps={deps().d} />);
  expect(screen.getByRole('tab', { name: /New 2/ })).toBeTruthy();
  expect(screen.getByRole('tab', { name: /Packing 1/ })).toBeTruthy();
  expect(screen.getByRole('tab', { name: /Ready 1/ })).toBeTruthy();
});

test('tapping Start packing calls advance with the card\'s version', async () => {
  const { d } = deps();
  render(<Board initial={{ orders: [o('a', 'paid', { version: 7 })], doneToday: [], attention: [] }} accepting deps={d} />);
  fireEvent.click(screen.getByRole('button', { name: 'Start packing' }));
  await waitFor(() => expect(d.advance).toHaveBeenCalledWith('a', 'preparing', 7));
});

test('stale action returns CONFLICT and the board refetches', async () => {
  const { d } = deps({ advance: vi.fn(async () => ({ ok: false as const, error: 'CONFLICT' as const })) });
  render(<Board initial={initial} accepting deps={d} />);
  fireEvent.click(screen.getAllByRole('button', { name: 'Start packing' })[0]);
  expect(await screen.findByText('This order was updated on another device. Refreshed.')).toBeTruthy();
  expect(d.fetchBoard).toHaveBeenCalled();
});

test('attention items render in the strip with their note', () => {
  const flagged = o('x', 'expired', { attention: 'amount_mismatch', attentionNote: 'Paystack reported the wrong amount.' });
  const withAttention = { orders: [], doneToday: [], attention: [flagged] };
  render(<Board initial={withAttention} accepting deps={deps().d} />);
  const strip = screen.getByRole('region', { name: 'Needs your attention' });
  expect(strip.textContent).toMatch(/Paystack reported the wrong amount/);
});

test('connection indicator shows Reconnecting when the live link drops', () => {
  const { d, setStatus } = deps();
  render(<Board initial={initial} accepting deps={d} />);
  expect(screen.getByText('Live')).toBeTruthy();
  setStatus('reconnecting');
  expect(screen.getByText('Reconnecting…')).toBeTruthy();
});

test('the taking-orders switch calls setAccepting', async () => {
  const { d } = deps();
  render(<Board initial={initial} accepting deps={d} />);
  fireEvent.click(screen.getByRole('switch', { name: 'Taking orders' }));
  await waitFor(() => expect(d.setAccepting).toHaveBeenCalledWith(false));
});

test('a system problem shows a banner linking to Today', () => {
  render(<Board initial={initial} accepting deps={deps().d} healthIssue="2 background tasks failed. Check them or contact your developer." />);
  const link = screen.getByRole('link', { name: /2 background tasks failed/ });
  expect(link.getAttribute('href')).toBe('/admin/today');
});

test('the taking-orders switch is a 48px tap target (owner UI rule)', () => {
  render(<Board initial={initial} accepting deps={deps().d} />);
  expect(screen.getByRole('switch', { name: 'Taking orders' }).className).toMatch(/\bh-12\b/);
});

test('with delivery on, an "On the road" column appears and a rider arriving is flagged on the card', () => {
  const riding = o('r', 'preparing', { fulfillment: 'delivery', delivery: { status: 'rider_assigned', riderName: 'Tunde', riderPhone: '+2348011111111', provider: 'mock', eta: null } });
  const road = o('s', 'out_for_delivery', { fulfillment: 'delivery', delivery: { status: 'picked_up', riderName: 'Bayo', riderPhone: '+2348022222222', provider: 'mock', eta: null } });
  render(<Board initial={{ orders: [riding, road], doneToday: [], attention: [] }} accepting deps={deps().d} deliveryEnabled />);
  expect(screen.getByRole('tab', { name: /On the road 1/ })).toBeTruthy();
  const card = screen.getByRole('article', { name: `Order ${riding.ref}` });
  expect(card.textContent).toMatch(/Rider arriving · Tunde/);
});

test('without delivery and no orders on the road, there is no fourth column', () => {
  render(<Board initial={initial} accepting deps={deps().d} />);
  expect(screen.queryByRole('tab', { name: /On the road/ })).toBeNull();
});
