import { expect, test } from 'vitest';
import { getStoreState } from '@/server/store/hours';
import { storeCopy } from '@/lib/store-copy';

const s = { acceptingOrders: true, openTime: '09:00', closeTime: '17:00' };
const copy = (iso: string, settings = s) => {
  const now = new Date(iso);
  return storeCopy(getStoreState(now, settings), now, settings.openTime, settings.closeTime);
};

test('open', () => expect(copy('2026-11-30T10:00:00Z')).toEqual({ status: 'Open now, till 5pm', closed: null }));
test('before opening today', () => expect(copy('2026-11-30T06:00:00Z').closed).toBe('Ordering opens at 9am'));
test('after closing', () => expect(copy('2026-11-30T18:00:00Z').closed).toBe('Ordering opens tomorrow at 9am'));
test('switched off', () => expect(copy('2026-11-30T10:00:00Z', { ...s, acceptingOrders: false }).closed).toBe('Not taking orders right now'));

test('formatHour keeps minutes', async () => {
  const { formatHour } = await import('@/lib/store-copy');
  expect(formatHour('09:00')).toBe('9am');
  expect(formatHour('09:30')).toBe('9:30am');
  expect(formatHour('12:00')).toBe('12pm');
  expect(formatHour('17:45')).toBe('5:45pm');
});

test('heroLine never repeats itself', async () => {
  const { heroLine } = await import('@/lib/store-copy');
  expect(heroLine(null)).toMatch(/^Steamed in leaves/);
  expect(heroLine('Ordering opens at 9am')).toBe("We're closed right now. Ordering opens at 9am.");
  expect(heroLine('Not taking orders right now')).toBe("We're not taking orders right now. Please check back soon.");
});

test('withFullStop adds one only when missing', async () => {
  const { withFullStop } = await import('@/lib/store-copy');
  expect(withFullStop('Both fillings in one wrap')).toBe('Both fillings in one wrap.');
  expect(withFullStop('Both fillings in one wrap.')).toBe('Both fillings in one wrap.');
  expect(withFullStop('Really good!')).toBe('Really good!');
});

test('heroLine does not promise delivery while delivery is switched off', async () => {
  const { heroLine } = await import('@/lib/store-copy');
  expect(heroLine(null, { delivery: false })).toBe('Steamed in leaves the Ibadan way. Order online and pick up hot from the kitchen.');
  expect(heroLine(null, { delivery: true })).toMatch(/Delivered across the city/);
});
