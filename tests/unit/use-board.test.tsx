// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { useBoard, type BoardFeed } from '@/components/admin/use-board';

const empty = { orders: [], doneToday: [], attention: [] };
afterEach(cleanup);

test('Offline clears once a fetch succeeds again, even if the live link never dropped', async () => {
  let fail = true;
  const fetchBoard = vi.fn(async () => {
    if (fail) throw new Error('network');
    return empty;
  });
  const { result } = renderHook(() => useBoard(empty, { fetchBoard, subscribe: (_c, s) => (s('live'), () => {}) }));
  await act(() => result.current.refresh());
  expect(result.current.connection).toBe('offline');
  fail = false;
  await act(() => result.current.refresh());
  expect(result.current.connection).toBe('live');
});

test('resuming after sign-in re-subscribes the live link with the new session', async () => {
  const stop = vi.fn();
  const subscribe = vi.fn<BoardFeed['subscribe']>(() => stop);
  const { result } = renderHook(() => useBoard(empty, { fetchBoard: async () => empty, subscribe }));
  expect(subscribe).toHaveBeenCalledTimes(1);
  await act(() => result.current.resume());
  expect(stop).toHaveBeenCalledTimes(1);
  expect(subscribe).toHaveBeenCalledTimes(2);
});
