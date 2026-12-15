import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('@vercel/analytics', () => ({ track: vi.fn() }));
import { track } from '@vercel/analytics';
import { trackEvent } from '@/lib/analytics';

afterEach(() => vi.clearAllMocks());

describe('trackEvent', () => {
  test('forwards the event name and props to the analytics sink', () => {
    trackEvent('add_to_cart', { items: 2 });
    expect(track).toHaveBeenCalledWith('add_to_cart', { items: 2 });
  });

  test('never throws when the sink fails', () => {
    vi.mocked(track).mockImplementationOnce(() => {
      throw new Error('boom');
    });
    expect(() => trackEvent('purchase')).not.toThrow();
  });
});
