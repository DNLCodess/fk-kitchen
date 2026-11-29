import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const css = readFileSync('src/styles/tokens.css', 'utf8');
const token = (name: string) => css.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))?.[1]?.toUpperCase();

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe('design tokens (spec §2a)', () => {
  test.each([
    ['forest', '#1B3029'],
    ['forest-ink', '#13201E'],
    ['gold', '#F7C877'],
    ['ink', '#121614'],
    ['ink-2', '#5C6661'],
    ['rust', '#8A4B2A'],
  ])('--%s is %s', (name, hex) => {
    expect(token(name)).toBe(hex);
  });

  test('text colours meet WCAG AA on white', () => {
    expect(contrast(token('ink')!, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('ink-2')!, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('owner-ink-2')!, '#FFFFFF')).toBeGreaterThanOrEqual(7);
  });

  test('white on forest and gold on forest-ink meet AA', () => {
    expect(contrast('#FFFFFF', token('forest')!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('gold')!, token('forest-ink')!)).toBeGreaterThanOrEqual(4.5);
  });
});
