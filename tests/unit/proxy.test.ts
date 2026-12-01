import { expect, test } from 'vitest';
import { adminRedirect, safeNext } from '@/server/auth/proxy-rules';

test.each([
  ['/admin/orders', false, '/admin/login?next=%2Fadmin%2Forders'],
  ['/admin', false, '/admin/login?next=%2Fadmin'],
  ['/admin/login', false, null],
  ['/admin/reset', false, null],
  ['/admin/orders', true, null],
  // A signed-in user who isn't (or can't be confirmed as) an owner must be able to see the
  // sign-in page; redirecting them would loop with requireOwner().
  ['/admin/login', true, null],
] as const)('%s signed-in=%s → %s', (path, signedIn, expected) => {
  expect(adminRedirect(path, signedIn)).toBe(expected);
});

test('safeNext only allows in-app admin paths (no open redirects)', () => {
  expect(safeNext('/admin/menu')).toBe('/admin/menu');
  expect(safeNext('https://evil.example/admin')).toBe('/admin/orders');
  expect(safeNext('//evil.example')).toBe('/admin/orders');
  expect(safeNext('/checkout')).toBe('/admin/orders');
  expect(safeNext(null)).toBe('/admin/orders');
});
