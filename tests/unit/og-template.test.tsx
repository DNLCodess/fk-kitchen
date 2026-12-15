// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { render } from '@testing-library/react';
import { OgTemplate } from '@/components/seo/og-template';

describe('OgTemplate', () => {
  test('shows the title and the price subtitle', () => {
    const { container } = render(<OgTemplate title="Egg and fish moinmoin" subtitle="NGN 1,500" />);
    expect(container.textContent).toContain('Egg and fish moinmoin');
    expect(container.textContent).toContain('NGN 1,500');
  });

  test('renders with only a title (no throw)', () => {
    const { container } = render(<OgTemplate title="FK Kitchen moinmoin" />);
    expect(container.textContent).toContain('FK Kitchen moinmoin');
  });
});
