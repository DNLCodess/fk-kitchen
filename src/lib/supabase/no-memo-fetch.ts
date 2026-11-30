/**
 * Next.js memoizes identical GET fetches within one server render. Our server reads data it has
 * just written (e.g. verify a payment, then re-read the order), so every request gets its own
 * AbortSignal, which is the documented opt-out (node_modules/next/dist/docs/.../fetch.md).
 */
export function noMemoFetch(base: typeof fetch = fetch): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) =>
    base(input, { ...init, signal: init?.signal ?? new AbortController().signal })) as typeof fetch;
}
