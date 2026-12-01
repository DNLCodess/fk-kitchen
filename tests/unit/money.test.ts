import { describe, expect, test } from 'vitest';
import { assertKobo, formatNaira, nairaToKobo, sumKobo } from '@/lib/money';

describe('money', () => {
  test('converts naira to kobo', () => {
    expect(nairaToKobo(500)).toBe(50000);
  });
  test('formats whole naira without decimals', () => {
    expect(formatNaira(100000)).toBe('₦1,000');
    expect(formatNaira(0)).toBe('₦0');
  });
  test('formats kobo remainders with two decimals', () => {
    expect(formatNaira(60914)).toBe('₦609.14');
    expect(formatNaira(394417)).toBe('₦3,944.17');
  });
  test('sums kobo', () => {
    expect(sumKobo([50000, 60000])).toBe(110000);
  });
  test('rejects non-integer, negative and unsafe values', () => {
    expect(() => assertKobo(1.5)).toThrow();
    expect(() => assertKobo(-1)).toThrow();
    expect(() => assertKobo(Number.MAX_SAFE_INTEGER + 1)).toThrow();
    expect(() => assertKobo(100)).not.toThrow();
  });
});
