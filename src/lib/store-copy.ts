import { lagosParts } from '@/lib/time';
import type { StoreState } from '@/server/store/hours';

/** '09:00' → '9am', '17:45' → '5:45pm'. */
export const formatHour = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, '0')}${suffix}` : `${h12}${suffix}`;
};

/** Customer-facing open/closed wording (mockups: home hero + closed state). */
export function storeCopy(state: StoreState, now: Date, openTime: string, closeTime: string) {
  if (state.isOpen) return { status: `Open now, till ${formatHour(closeTime)}`, closed: null };
  if (state.reason === 'switched_off') return { status: 'Not taking orders', closed: 'Not taking orders right now' };
  const tomorrow = state.nextOpenAt && lagosParts(state.nextOpenAt).d !== lagosParts(now).d;
  const when = `${tomorrow ? 'tomorrow ' : ''}at ${formatHour(openTime)}`;
  return { status: 'Closed now', closed: `Ordering opens ${when}` };
}

export function withFullStop(text: string): string {
  const t = text.trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/** The sentence under the hero heading. */
export function heroLine(
  closedMessage: string | null,
  offers: { delivery: boolean; closedMessage?: string | null } = { delivery: true },
): string {
  if (!closedMessage) {
    return offers.delivery
      ? 'Steamed in leaves the Ibadan way. Delivered across the city, or pick up from the kitchen.'
      : 'Steamed in leaves the Ibadan way. Order online and pick up hot from the kitchen.';
  }
  if (closedMessage.startsWith('Not taking orders')) {
    return offers.closedMessage?.trim() || "We're not taking orders right now. Please check back soon.";
  }
  return `We're closed right now. ${withFullStop(closedMessage)}`;
}
