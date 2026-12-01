const HOME = '/admin/orders';
const PUBLIC_ADMIN = ['/admin/login', '/admin/reset'];

/** Where an /admin request should go instead, or null to let it through. */
export function adminRedirect(pathname: string, signedIn: boolean): string | null {
  const isPublic = PUBLIC_ADMIN.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!signedIn) return isPublic ? null : `/admin/login?next=${encodeURIComponent(pathname)}`;
  return pathname === '/admin/login' ? HOME : null;
}

/** Post-sign-in destination: only in-app /admin paths, never an open redirect. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/admin') || next.startsWith('//')) return HOME;
  return next;
}
