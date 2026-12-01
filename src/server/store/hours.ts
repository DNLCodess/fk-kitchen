import { lagosDateAt, lagosMinuteOfDay } from '@/lib/time';

export type StoreHoursSettings = {
  acceptingOrders: boolean;
  /** 'HH:MM' Lagos time */
  openTime: string;
  closeTime: string;
};

export type StoreState = {
  isOpen: boolean;
  reason: 'open' | 'before_hours' | 'after_hours' | 'switched_off';
  nextOpenAt: Date | null;
};

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Open interval is [open, close) in Africa/Lagos. */
export function getStoreState(now: Date, s: StoreHoursSettings): StoreState {
  if (!s.acceptingOrders) return { isOpen: false, reason: 'switched_off', nextOpenAt: null };
  const minute = lagosMinuteOfDay(now);
  const open = toMinutes(s.openTime);
  const close = toMinutes(s.closeTime);
  if (minute < open) {
    return { isOpen: false, reason: 'before_hours', nextOpenAt: lagosDateAt(now, s.openTime) };
  }
  if (minute >= close) {
    return { isOpen: false, reason: 'after_hours', nextOpenAt: lagosDateAt(now, s.openTime, 1) };
  }
  return { isOpen: true, reason: 'open', nextOpenAt: null };
}
