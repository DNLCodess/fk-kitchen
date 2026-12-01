'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { NewOrderAlert } from './new-order-alert';
import { unlockAudio } from './chime';
import { useBoard, type BoardData, type BoardFeed } from './use-board';

type Feed = ReturnType<typeof useBoard> & { shiftOn: boolean; startShift: () => Promise<void> };
const FeedContext = createContext<Feed | null>(null);

/** The owner layout's live feed, or null outside it. */
export function useOwnerFeed() {
  return useContext(FeedContext);
}

/**
 * Lives in the owner layout so it survives moving between pages: one live link, the loud
 * new-order alert on every owner page (FR-24), and the started shift's sound unlock and
 * screen wake lock (E32).
 */
export function OwnerFeed({
  feed,
  initial = null,
  play,
  overlay,
  children,
}: {
  feed: BoardFeed;
  initial?: BoardData | null;
  /** Alert sound; defaults to the generated chime. */
  play?: () => void;
  /** Rendered over the page (e.g. sign-in when the session expires) without unmounting it. */
  overlay?: (props: { signedOut: boolean; refresh: () => Promise<void> }) => React.ReactNode;
  children: React.ReactNode;
}) {
  const board = useBoard(initial, feed);
  const [shiftOn, setShiftOn] = useState(false);
  const lock = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!shiftOn) return;
    const request = async () => {
      try {
        lock.current = await navigator.wakeLock?.request('screen');
      } catch {
        // Not supported or refused (e.g. low battery): sound still works.
      }
    };
    void request();
    const again = () => document.visibilityState === 'visible' && void request();
    document.addEventListener('visibilitychange', again);
    return () => {
      document.removeEventListener('visibilitychange', again);
      void lock.current?.release();
    };
  }, [shiftOn]);

  const value: Feed = {
    ...board,
    shiftOn,
    startShift: async () => {
      await unlockAudio();
      setShiftOn(true);
    },
  };
  return (
    <FeedContext.Provider value={value}>
      {children}
      <NewOrderAlert orders={board.data.orders} play={play} />
      {overlay?.({ signedOut: board.signedOut, refresh: board.resume })}
    </FeedContext.Provider>
  );
}
