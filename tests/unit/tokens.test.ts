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

test('every design-token colour used as a Tailwind class is registered in @theme', async () => {
  const { readdirSync } = await import('node:fs');
  const files = (readdirSync('src', { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx')).map((f) => `src/${f}`);
  const tokenNames = [...css.matchAll(/--([a-z0-9-]+):\s*#/g)].map((m) => m[1]);
  const theme = readFileSync('src/app/globals.css', 'utf8');
  const used = new Set<string>();
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/(?:^|[\s"'`:])(?:text|bg|border|ring|fill|stroke|outline)-([a-z][a-z0-9-]*?)(?:\/\d+)?(?=[\s"'`])/g)) {
      if (tokenNames.includes(m[1])) used.add(m[1]);
    }
  }
  const missing = [...used].filter((n) => !theme.includes(`--color-${n}:`));
  expect(missing).toEqual([]);
});
