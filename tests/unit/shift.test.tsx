// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Board, type BoardDeps } from '@/components/admin/board';
import { NewOrderAlert } from '@/components/admin/new-order-alert';
import { useBoard } from '@/components/admin/use-board';
import type { BoardOrder } from '@/server/admin/orders';

const o = (id: string, status: BoardOrder['status'] = 'paid'): BoardOrder => ({
  id, ref: `FK-${id}`, status, version: 1, fulfillment: 'pickup', createdAt: '2026-12-01T10:00:00Z', paidAt: '2026-12-01T10:01:00Z',
  items: [{ name: 'Fish', qty: 2 }], totalKobo: 101523, customerName: 'Ade', customerPhone: '+2349059445993', attention: null, attentionNote: null, delivery: null,
});
beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('a new paid order rings every 4 seconds until acknowledged', () => {
  vi.useFakeTimers();
  const play = vi.fn();
  render(<NewOrderAlert orders={[o('A1')]} play={play} />);
  expect(screen.getByRole('alertdialog', { name: /New order FK-A1/ })).toBeTruthy();
  expect(play).toHaveBeenCalledTimes(1);
  act(() => vi.advanceTimersByTime(4000));
  expect(play).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
  act(() => vi.advanceTimersByTime(12000));
  expect(play).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

test('acknowledged orders do not ring again after a reload', () => {
  const play = vi.fn();
  const first = render(<NewOrderAlert orders={[o('A2')]} play={play} />);
  fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
  first.unmount();
  render(<NewOrderAlert orders={[o('A2')]} play={play} />);
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

test('orders that are no longer New do not ring', () => {
  const play = vi.fn();
  render(<NewOrderAlert orders={[o('A3', 'preparing')]} play={play} />);
  expect(play).not.toHaveBeenCalled();
});

test('board refetches on reconnect and on visibility change', async () => {
  let status: (s: 'live' | 'reconnecting' | 'offline') => void = () => {};
  const fetchBoard = vi.fn(async () => ({ orders: [], doneToday: [], attention: [] }));
  renderHook(() =>
    useBoard({ orders: [], doneToday: [], attention: [] }, { fetchBoard, subscribe: (_c, s) => ((status = s), () => {}) }),
  );
  act(() => status('reconnecting'));
  act(() => status('live'));
  await waitFor(() => expect(fetchBoard).toHaveBeenCalledTimes(1));
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await waitFor(() => expect(fetchBoard).toHaveBeenCalledTimes(2));
});

test('expired session shows the login overlay and keeps the board mounted', async () => {
  const deps: BoardDeps = {
    fetchBoard: vi.fn(async () => null),
    subscribe: (_c, s) => (s('reconnecting'), () => {}),
    advance: vi.fn(),
    setAccepting: vi.fn(async () => ({ ok: true })),
  };
  render(
    <Board
      initial={{ orders: [o('B1')], doneToday: [], attention: [] }}
      accepting
      deps={deps}
      overlay={({ signedOut }) => (signedOut ? <div role="dialog" aria-label="Sign in again" /> : null)}
    />,
  );
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await screen.findByRole('dialog', { name: 'Sign in again' })).toBeTruthy();
  expect(screen.getByRole('article', { name: 'Order FK-B1' })).toBeTruthy();
});
