// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Logo } from '@/components/brand/logo';
import { Leaf } from '@/components/brand/leaf';
import { Roofs } from '@/components/brand/roofs';

describe('Logo', () => {
  test('is an accessible image named FK Kitchen', () => {
    render(<Logo size={48} />);
    expect(screen.getByRole('img', { name: 'FK Kitchen' })).toBeTruthy();
  });
  test('keeps every animatable part id', () => {
    const { container } = render(<Logo size={48} idPrefix="t" />);
    for (const id of ['rings', 'laurel-left-g', 'whisk-g', 'spoon-g', 'hat-g', 'letter-f-g', 'letter-k-g', 'kitchen-6-g']) {
      expect(container.querySelector(`[data-part="${id}"]`), id).not.toBeNull();
    }
  });
});

describe('Leaf', () => {
  test('is decorative and carries its variant class', () => {
    const { container } = render(<Leaf variant="todo" size={24} />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(container.firstElementChild!.classList.contains('leaf--todo')).toBe(true);
  });
  test('draws side veins only for the realistic variant', () => {
    expect(render(<Leaf variant="real" size={96} />).container.querySelector('.leaf__vein')).not.toBeNull();
    expect(render(<Leaf variant="default" size={16} />).container.querySelector('.leaf__vein')).toBeNull();
  });
});

describe('Roofs', () => {
  test('renders a decorative roofline', () => {
    const { container } = render(<Roofs />);
    expect(container.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });
});
