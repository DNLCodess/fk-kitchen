'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardOrder } from '@/server/admin/orders';

export type BoardData = { orders: BoardOrder[]; doneToday: BoardOrder[]; attention: BoardOrder[] };
export type Connection = 'live' | 'reconnecting' | 'offline';
export type Unsubscribe = () => void;
export type BoardFeed = {
  /** null means the session is gone (sign in again). */
  fetchBoard: () => Promise<BoardData | null>;
  subscribe: (onChange: () => void, onStatus: (s: Connection) => void) => Unsubscribe;
};

const POLL_MS = 30_000;

/**
 * Live board data (spec NFR-R2, E31): Realtime changes trigger a refetch; so do reconnecting,
 * the phone waking (visibilitychange), and a 30 s fallback poll.
 */
export function useBoard(initial: BoardData, feed: BoardFeed) {
  const [data, setData] = useState(initial);
  const [connection, setConnection] = useState<Connection>('reconnecting');
  const [signedOut, setSignedOut] = useState(false);
  const last = useRef<Connection>('reconnecting');

  const refresh = useCallback(async () => {
    try {
      const next = await feed.fetchBoard();
      if (next === null) setSignedOut(true);
      else {
        setData(next);
        setSignedOut(false);
      }
    } catch {
      setConnection('offline');
    }
  }, [feed]);

  useEffect(() => {
    const stop = feed.subscribe(
      () => void refresh(),
      (s) => {
        // Catch up on anything missed while the link was down.
        if (s === 'live' && last.current !== 'live') void refresh();
        last.current = s;
        setConnection(s);
      },
    );
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    const poll = setInterval(() => void refresh(), POLL_MS);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
      clearInterval(poll);
    };
  }, [feed, refresh]);

  return { data, connection, signedOut, refresh, setSignedOut };
}
