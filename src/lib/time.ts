export const LAGOS_TZ = 'Africa/Lagos';

const fmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: LAGOS_TZ,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
});

export type LagosParts = { y: number; m: number; d: number; hh: number; mm: number; weekday: string };

export function lagosParts(date: Date): LagosParts {
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  return {
    y: Number(p.year),
    m: Number(p.month),
    d: Number(p.day),
    hh: Number(p.hour),
    mm: Number(p.minute),
    weekday: p.weekday,
  };
}

/** Offset of Lagos from UTC at `date`, in minutes (Lagos has no DST, but derive it anyway). */
function lagosOffsetMinutes(date: Date): number {
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** The instant that is `hhmm` on the Lagos calendar day of `base` (+ addDays). */
export function lagosDateAt(base: Date, hhmm: string, addDays = 0): Date {
  const { y, m, d } = lagosParts(base);
  const [hh, mm] = hhmm.split(':').map(Number);
  const naiveUtc = Date.UTC(y, m - 1, d + addDays, hh, mm);
  return new Date(naiveUtc - lagosOffsetMinutes(new Date(naiveUtc)) * 60000);
}

/** Minutes since Lagos midnight. */
export function lagosMinuteOfDay(date: Date): number {
  const { hh, mm } = lagosParts(date);
  return hh * 60 + mm;
}
