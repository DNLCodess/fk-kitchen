// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { render } from '@testing-library/react';
import * as Faq from '@/app/(public)/faq/page';
import { FAQ } from '@/content/faq';

describe('faq page', () => {
  test('canonical points at /faq', () => {
    expect(Faq.metadata.alternates?.canonical).toBe('/faq');
  });

  test('renders one h1, a JSON-LD script, and every question as crawlable text', () => {
    const { container } = render(<Faq.FaqContent />);
    expect(container.querySelectorAll('h1').length).toBe(1);
    expect(container.querySelector('script[type="application/ld+json"]')).not.toBeNull();
    for (const { q } of FAQ) {
      expect(container.textContent).toContain(q);
    }
  });
});
