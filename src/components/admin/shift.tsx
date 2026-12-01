'use client';

import { useEffect, useRef, useState } from 'react';
import { unlockAudio } from './chime';

/**
 * "Start shift" (E32): a tap unlocks sound and keeps the screen awake while the board is open.
 * Until then the board shows a banner asking for it, because browsers block sound without a tap.
 */
export function ShiftBar() {
  const [on, setOn] = useState(false);
  const lock = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!on) return;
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
  }, [on]);

  if (on) return null;
  return (
    <div className="mx-3 mt-3 rounded-2xl bg-forest p-4 text-white">
      <p className="text-[17px]">Start your shift so new orders ring and the screen stays on.</p>
      <button
        type="button"
        onClick={async () => {
          await unlockAudio();
          setOn(true);
        }}
        className="mt-3 h-14 w-full rounded-2xl bg-gold text-[18px] font-semibold whitespace-nowrap text-forest-ink"
      >
        Start shift
      </button>
    </div>
  );
}
