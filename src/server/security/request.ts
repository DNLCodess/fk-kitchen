/** Best-effort client IP for rate limiting (Vercel sets x-forwarded-for). */
export function clientIp(h: Headers): string {
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}
