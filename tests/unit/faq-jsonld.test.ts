import { describe, expect, test } from 'vitest';
import { faqJsonLd } from '@/server/seo/jsonld';
import { FAQ } from '@/content/faq';

describe('FAQ content', () => {
  test('no answer hardcodes a delivery radius (the live deliveryRadiusKm is the source of truth)', () => {
    for (const { a } of FAQ) expect(a, a).not.toMatch(/\d+\s*km/i);
  });
});

describe('faqJsonLd', () => {
  test('is a FAQPage with one Question/Answer per entry', () => {
    const out = faqJsonLd(FAQ);
    expect(out['@type']).toBe('FAQPage');
    const main = out.mainEntity as Array<Record<string, unknown>>;
    expect(main.length).toBe(FAQ.length);
    expect(main.length).toBeGreaterThan(0);
    for (const q of main) {
      expect(q['@type']).toBe('Question');
      const ans = q.acceptedAnswer as Record<string, unknown>;
      expect(ans['@type']).toBe('Answer');
      expect(String(ans.text).length).toBeGreaterThan(0);
    }
  });
});
