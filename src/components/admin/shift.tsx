'use client';

import { useOwnerFeed } from './owner-feed';

/**
 * "Start shift" (E32): a tap unlocks sound and keeps the screen awake on every owner page.
 * Until then the board shows this banner, because browsers block sound without a tap.
 */
export function ShiftBar() {
  const feed = useOwnerFeed();
  if (!feed || feed.shiftOn) return null;
  return (
    <div className="mx-3 mt-3 rounded-2xl bg-forest p-4 text-white">
      <p className="text-[17px]">Start your shift so new orders ring and the screen stays on.</p>
      <button
        type="button"
        onClick={() => void feed.startShift()}
        className="mt-3 h-14 w-full rounded-2xl bg-gold text-[18px] font-semibold whitespace-nowrap text-forest-ink"
      >
        Start shift
      </button>
    </div>
  );
}
