/**
 * Client IP for rate limiting. Prefer x-real-ip, which the hosting platform sets; otherwise take
 * the right-most x-forwarded-for entry (appended by our proxy). The left-most entry is whatever
 * the client claims and must never be trusted. Per-phone limits back this up regardless.
 */
export function clientIp(h: Headers): string {
  const real = h.get('x-real-ip')?.trim();
  if (real) return real;
  const hops = h.get('x-forwarded-for')?.split(',').map((s) => s.trim()).filter(Boolean) ?? [];
  return hops.at(-1) ?? 'unknown';
}
