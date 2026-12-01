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
export function useBoard(initial: BoardData | null, feed: BoardFeed) {
  const [data, setData] = useState<BoardData>(initial ?? { orders: [], doneToday: [], attention: [] });
  /** False until there is real data: the server's first render or a first successful fetch. */
  const [loaded, setLoaded] = useState(initial !== null);
  // The live link and our own fetches fail independently: Offline shows while the last fetch
  // failed, and clears as soon as one succeeds (the socket may never have dropped).
  const [socket, setSocket] = useState<Connection>('reconnecting');
  const [fetchFailed, setFetchFailed] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  /** Bumped to re-create the live link, e.g. with a new session after signing in again. */
  const [generation, setGeneration] = useState(0);
  const last = useRef<Connection>('reconnecting');

  const refresh = useCallback(async () => {
    try {
      const next = await feed.fetchBoard();
      setFetchFailed(false);
      if (next === null) setSignedOut(true);
      else {
        setData(next);
        setLoaded(true);
        setSignedOut(false);
      }
    } catch {
      setFetchFailed(true);
    }
  }, [feed]);

  const resume = useCallback(async () => {
    setSignedOut(false);
    setGeneration((g) => g + 1);
    await refresh();
  }, [refresh]);

  useEffect(() => {
    const stop = feed.subscribe(
      () => void refresh(),
      (s) => {
        // Catch up on anything missed while the link was down.
        if (s === 'live' && last.current !== 'live') void refresh();
        last.current = s;
        setSocket(s);
      },
    );
    // No server render to start from (the owner layout): fetch straight away, not at the first poll.
    const first = initial === null && generation === 0 ? setTimeout(() => void refresh(), 0) : undefined;
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    const poll = setInterval(() => void refresh(), POLL_MS);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
      clearInterval(poll);
      clearTimeout(first);
    };
    // `initial` only matters on the first run; re-running for it would drop the live link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed, refresh, generation]);

  const connection: Connection = fetchFailed ? 'offline' : socket;
  return { data, loaded, connection, signedOut, refresh, resume, setSignedOut };
}
