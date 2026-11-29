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
