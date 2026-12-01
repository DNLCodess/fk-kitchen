import { describe, expect, test } from 'vitest';
import { isVerifyDue } from '@/server/payments/reconcile-schedule';

const T0 = new Date('2026-12-01T10:00:00Z');
const at = (min: number, sec = 0) => new Date(T0.getTime() + min * 60_000 + sec * 1000);
const order = { createdAt: T0, expiresAt: at(30) };
const pay = (over: Partial<{ status: string; verifyCount: number; lastVerifiedAt: Date | null }> = {}) => ({
  status: 'initialized', verifyCount: 0, lastVerifiedAt: null, ...over,
});

describe('isVerifyDue', () => {
  test('not before 2 minutes, then due', () => {
    expect(isVerifyDue(order, pay(), at(1))).toBe(false);
    expect(isVerifyDue(order, pay(), at(2))).toBe(true);
  });
  test('after one check, next at 5 minutes', () => {
    const p = pay({ verifyCount: 1, lastVerifiedAt: at(2) });
    expect(isVerifyDue(order, p, at(3))).toBe(false);
    expect(isVerifyDue(order, p, at(5))).toBe(true);
  });
  test('steps continue at 10 and 30 minutes', () => {
    expect(isVerifyDue(order, pay({ verifyCount: 2, lastVerifiedAt: at(5) }), at(9))).toBe(false);
    expect(isVerifyDue(order, pay({ verifyCount: 2, lastVerifiedAt: at(5) }), at(10))).toBe(true);
    expect(isVerifyDue(order, pay({ verifyCount: 3, lastVerifiedAt: at(10) }), at(29))).toBe(false);
  });
  test('a pending (bank transfer) payment is checked every minute', () => {
    expect(isVerifyDue(order, pay({ status: 'pending', verifyCount: 5, lastVerifiedAt: at(40) }), at(40, 30))).toBe(false);
    expect(isVerifyDue(order, pay({ status: 'pending', verifyCount: 5, lastVerifiedAt: at(40) }), at(41, 1))).toBe(true);
  });
  test('one more check at expiry if not checked since', () => {
    const o = { createdAt: T0, expiresAt: at(20) };
    expect(isVerifyDue(o, pay({ verifyCount: 3, lastVerifiedAt: at(10) }), at(20))).toBe(true);
    expect(isVerifyDue(o, pay({ verifyCount: 4, lastVerifiedAt: at(20, 5) }), at(21))).toBe(false);
  });
  test('after the last step and the expiry check, a non-pending payment is not re-checked', () => {
    expect(isVerifyDue(order, pay({ verifyCount: 5, lastVerifiedAt: at(31) }), at(40))).toBe(false);
  });
});
