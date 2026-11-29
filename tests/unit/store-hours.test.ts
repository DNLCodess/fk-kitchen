import { describe, expect, test } from 'vitest';
import { getStoreState } from '@/server/store/hours';

const s = { acceptingOrders: true, openTime: '09:00', closeTime: '17:00' };
const at = (iso: string) => new Date(iso);

describe('getStoreState (Africa/Lagos, UTC+1)', () => {
  test('one minute before opening is before_hours, opening today', () => {
    const r = getStoreState(at('2026-11-30T07:59:00Z'), s);
    expect(r).toEqual({
      isOpen: false,
      reason: 'before_hours',
      nextOpenAt: at('2026-11-30T08:00:00Z'),
    });
  });
  test('opening minute is open', () => {
    expect(getStoreState(at('2026-11-30T08:00:00Z'), s).reason).toBe('open');
  });
  test('last minute before close is open', () => {
    expect(getStoreState(at('2026-11-30T15:59:00Z'), s).isOpen).toBe(true);
  });
  test('closing minute is after_hours, opening tomorrow', () => {
    const r = getStoreState(at('2026-11-30T16:00:00Z'), s);
    expect(r.reason).toBe('after_hours');
    expect(r.nextOpenAt).toEqual(at('2026-12-01T08:00:00Z'));
  });
  test('just after Lagos midnight belongs to the new Lagos day', () => {
    const r = getStoreState(at('2026-11-30T23:30:00Z'), s); // 00:30 on 1 Dec in Lagos
    expect(r.reason).toBe('before_hours');
    expect(r.nextOpenAt).toEqual(at('2026-12-01T08:00:00Z'));
  });
  test('manual switch off wins', () => {
    const r = getStoreState(at('2026-11-30T09:00:00Z'), { ...s, acceptingOrders: false });
    expect(r).toEqual({ isOpen: false, reason: 'switched_off', nextOpenAt: null });
  });
});
