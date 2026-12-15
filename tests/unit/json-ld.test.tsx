// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { JsonLd } from '@/components/seo/json-ld';

describe('JsonLd', () => {
  test('renders exactly one ld+json script with no raw closing tag', () => {
    const { container } = render(<JsonLd data={{ name: 'a</script><b>' }} />);
    const scripts = container.querySelectorAll('script[type="application/ld+json"]');
    expect(scripts.length).toBe(1);
    const text = scripts[0].textContent ?? '';
    expect(text).not.toContain('</script>');
    // < is unicode-escaped so it cannot break out of the script element,
    // yet still parses back to the original character.
    expect(text).toContain('\\u003c');
    expect(JSON.parse(text)).toEqual({ name: 'a</script><b>' });
  });

  test('serialises an array input to a JSON array', () => {
    const { container } = render(<JsonLd data={[{ a: 1 }, { b: 2 }]} />);
    const text = container.querySelector('script')!.textContent ?? '';
    expect(JSON.parse(text)).toEqual([{ a: 1 }, { b: 2 }]);
  });
});
