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

  test('a tester account is never accepted as an owner in production', async () => {
    vi.resetModules();
    vi.doMock('@/lib/env', () => ({ serverEnv: () => ({ appEnv: 'production' }) }));
    const { ownerFromUserId } = await import('@/server/auth/owner');
    result.current = { data: { user_id: 'u1', name: 'Test Owner', role: 'tester', active: true }, error: null };
    expect(await ownerFromUserId('u1')).toBeNull();
    result.current = { data: { user_id: 'u2', name: 'Owner', role: 'owner', active: true }, error: null };
    expect(await ownerFromUserId('u2')).toEqual({ userId: 'u2', name: 'Owner' });
    vi.doUnmock('@/lib/env');
  });
});
