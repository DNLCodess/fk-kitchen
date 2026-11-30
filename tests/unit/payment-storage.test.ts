// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { clearPending, readPending, savePending } from '@/components/payment/storage';

const entry = (at = Date.now()) => ({ ref: 'FK-4M8D', token: 't'.repeat(43), authorizationUrl: 'https://checkout.paystack.com/x', at });

afterEach(() => {
  clearPending();
  vi.restoreAllMocks();
});

describe('pending payment storage', () => {
  test('round-trips through localStorage', () => {
    savePending(entry());
    expect(readPending()).toMatchObject({ ref: 'FK-4M8D' });
    clearPending();
    expect(readPending()).toBeNull();
  });

  test('ignores entries older than 2 hours', () => {
    savePending(entry(Date.now() - 2 * 60 * 60 * 1000 - 1000));
    expect(readPending()).toBeNull();
  });

  test('falls back to the cookie when localStorage throws', () => {
    savePending(entry());
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(readPending()).toMatchObject({ ref: 'FK-4M8D' });
  });

  test('a malformed entry reads as nothing', () => {
    localStorage.setItem('fk-pending-payment', '{not json');
    document.cookie = 'fk-pending-payment=; max-age=0; path=/';
    expect(readPending()).toBeNull();
  });
});
