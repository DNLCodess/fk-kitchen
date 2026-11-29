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
