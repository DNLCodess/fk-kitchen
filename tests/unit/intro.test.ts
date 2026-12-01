import { describe, expect, test } from 'vitest';
import { INTRO_SEEN_KEY, shouldPlayIntro } from '@/lib/intro';

const storage = (v: string | null) => ({ getItem: () => v });

describe('shouldPlayIntro', () => {
  test('plays in full on the first visit', () => {
    expect(shouldPlayIntro(storage(null), false)).toBe('full');
  });
  test('only fades when the visitor prefers reduced motion', () => {
    expect(shouldPlayIntro(storage(null), true)).toBe('fade');
  });
  test('does not replay within the same visit', () => {
    expect(shouldPlayIntro(storage('1'), false)).toBe('none');
    expect(shouldPlayIntro(storage('1'), true)).toBe('none');
  });
  test('storage that throws (private mode) still plays without crashing', () => {
    const broken = { getItem: () => { throw new Error('denied'); } };
    expect(shouldPlayIntro(broken, false)).toBe('full');
  });
  test('uses a stable storage key', () => {
    expect(INTRO_SEEN_KEY).toBe('fk-intro-seen');
  });
});

describe('INTRO_BOOT_SCRIPT safety net', () => {
  test('removes the overlay by itself even if the app JavaScript never loads', async () => {
    const { INTRO_BOOT_SCRIPT, INTRO_FAILSAFE_MS } = await import('@/lib/intro');
    const { JSDOM } = await import('jsdom');
    const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { runScripts: 'outside-only', url: 'http://localhost/' });
    const w = dom.window as unknown as Window & { eval: (s: string) => void };
    w.matchMedia = (() => ({ matches: false })) as unknown as typeof w.matchMedia;
    w.eval(INTRO_BOOT_SCRIPT);
    expect(w.document.documentElement.dataset.intro).toBe('full');
    await new Promise((r) => setTimeout(r, INTRO_FAILSAFE_MS + 50));
    expect(w.document.documentElement.dataset.intro).toBeUndefined();
    expect(w.sessionStorage.getItem(INTRO_SEEN_KEY)).toBe('1');
    dom.window.close();
  });
});
