// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { OwnerFeed } from '@/components/admin/owner-feed';
import { ShiftBar } from '@/components/admin/shift';
import { type BoardFeed } from '@/components/admin/use-board';
import type { BoardOrder } from '@/server/admin/orders';

vi.mock('@/components/admin/chime', () => ({ playChime: vi.fn(), unlockAudio: vi.fn(async () => {}) }));

const o = (id: string): BoardOrder => ({
  id, ref: `FK-${id}`, status: 'paid', version: 1, fulfillment: 'pickup', createdAt: '2026-12-01T10:00:00Z', paidAt: '2026-12-01T10:01:00Z',
  items: [{ name: 'Fish', qty: 2 }], totalKobo: 101523, customerName: 'Ade', customerPhone: '+2349059445993', attention: null, attentionNote: null, delivery: null,
});
const empty = { orders: [], doneToday: [], attention: [] };
beforeEach(() => localStorage.clear());
afterEach(cleanup);

test('a new paid order rings on any owner page, not only the board (FR-24)', async () => {
  const feed: BoardFeed = { fetchBoard: vi.fn(async () => ({ ...empty, orders: [o('M1')] })), subscribe: (_c, s) => (s('live'), () => {}) };
  render(
    <OwnerFeed feed={feed} play={() => {}}>
      <p>Menu page</p>
    </OwnerFeed>,
  );
  expect(await screen.findByRole('alertdialog', { name: /New order FK-M1/ })).toBeTruthy();
});

test('a started shift stays started when the owner moves between pages', async () => {
  const feed: BoardFeed = { fetchBoard: vi.fn(async () => empty), subscribe: () => () => {} };
  const page = (board: boolean) => (
    <OwnerFeed feed={feed} play={() => {}}>
      {board ? <ShiftBar /> : <p>Menu page</p>}
    </OwnerFeed>
  );
  const { rerender } = render(page(true));
  fireEvent.click(screen.getByRole('button', { name: 'Start shift' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Start shift' })).toBeNull());
  rerender(page(false));
  rerender(page(true));
  expect(screen.queryByRole('button', { name: 'Start shift' })).toBeNull();
});

