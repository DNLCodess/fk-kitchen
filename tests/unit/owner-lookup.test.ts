import { describe, expect, test, vi } from 'vitest';

const result = vi.hoisted(() => ({ current: { data: null as unknown, error: null as unknown } }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => result.current }) }) }) }),
}));
vi.mock('@/lib/supabase/server', () => ({ createServerSupabase: vi.fn() }));

describe('ownerFromUserId', () => {
  test('a database error is an error, not "not an owner" (no misleading sign-out)', async () => {
    const { ownerFromUserId } = await import('@/server/auth/owner');
    result.current = { data: null, error: { message: 'connection reset' } };
    await expect(ownerFromUserId('u1')).rejects.toThrow(/connection reset/);
  });
});
