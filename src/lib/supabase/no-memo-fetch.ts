/**
 * Fetch for the server's Supabase client:
 * - Next.js memoizes identical GET fetches within one server render. Our server reads data it has
 *   just written (verify a payment, then re-read the order), so every request gets its own
 *   AbortSignal, which is the documented opt-out (node_modules/next/dist/docs/.../fetch.md).
 * - That signal also times out, so a stalled database request fails instead of hanging a
 *   checkout or a job run indefinitely.
 */
export function noMemoFetch(base: typeof fetch = fetch, timeoutMs = 10_000): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) =>
    base(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(timeoutMs) })) as typeof fetch;
}
