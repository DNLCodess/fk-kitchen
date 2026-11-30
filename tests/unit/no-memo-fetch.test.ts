import { expect, test, vi } from 'vitest';
import { noMemoFetch } from '@/lib/supabase/no-memo-fetch';

test('every request gets its own abort signal, opting out of Next render memoization', async () => {
  const base = vi.fn(async () => new Response('ok'));
  const f = noMemoFetch(base as unknown as typeof fetch);
  await f('https://x/rest/v1/orders?select=*');
  await f('https://x/rest/v1/orders?select=*');
  const signals = base.mock.calls.map((c) => (c as unknown as [string, RequestInit])[1].signal);
  expect(signals[0]).toBeInstanceOf(AbortSignal);
  expect(signals[0]).not.toBe(signals[1]);
});

test('an existing signal and other options are kept', async () => {
  const base = vi.fn(async () => new Response('ok'));
  const own = new AbortController().signal;
  await noMemoFetch(base as unknown as typeof fetch)('https://x', { method: 'POST', signal: own });
  expect((base.mock.calls[0] as unknown as [string, RequestInit])[1]).toMatchObject({ method: 'POST', signal: own });
});
