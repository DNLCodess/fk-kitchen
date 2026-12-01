import { describe, expect, test } from 'vitest';
import { computeTotals, grossUp, paystackFee } from '@/lib/paystack-fee';

describe('paystackFee', () => {
  test('1.5% with no flat fee under the threshold', () => {
    expect(paystackFee(100000)).toBe(1500); // exact case that breaks with float maths
  });
  test('caps at ₦2,000', () => {
    expect(paystackFee(15200000)).toBe(200000);
  });
});

describe('grossUp', () => {
  test.each([
    [60000, 60914, 914],
    [246000, 249747, 3747],
    [246500, 260407, 13907],
    [300000, 314721, 14721],
    [15000000, 15200000, 200000],
  ])('base %i kobo charges %i (fee %i)', (base, charge, fee) => {
    expect(grossUp(base)).toEqual({ chargeKobo: charge, feeKobo: fee });
  });

  test('kitchen always nets the base amount (within 1 kobo)', () => {
    for (let base = 100; base <= 20_000_000; base += 997) {
      const { chargeKobo } = grossUp(base);
      const net = chargeKobo - paystackFee(chargeKobo);
      expect(net - base).toBeGreaterThanOrEqual(0);
      expect(net - base).toBeLessThanOrEqual(1);
    }
  });
});

describe('computeTotals', () => {
  test('total is subtotal + delivery + processing', () => {
    const t = computeTotals(90000, 50000);
    expect(t.processingFeeKobo).toBe(grossUp(140000).feeKobo);
    expect(t.totalKobo).toBe(t.subtotalKobo + t.deliveryFeeKobo + t.processingFeeKobo);
  });
});
