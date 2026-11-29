import { lagosParts } from '@/lib/time';
import type { StoreState } from '@/server/store/hours';

const fmtHour = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, '0')}${suffix}` : `${h12}${suffix}`;
};

/** Customer-facing open/closed wording (mockups: home hero + closed state). */
export function storeCopy(state: StoreState, now: Date, openTime: string, closeTime: string) {
  if (state.isOpen) return { status: `Open now, till ${fmtHour(closeTime)}`, closed: null };
  if (state.reason === 'switched_off') return { status: 'Not taking orders', closed: 'Not taking orders right now' };
  const tomorrow = state.nextOpenAt && lagosParts(state.nextOpenAt).d !== lagosParts(now).d;
  const when = `${tomorrow ? 'tomorrow ' : ''}at ${fmtHour(openTime)}`;
  return { status: 'Closed now', closed: `Ordering opens ${when}` };
}
