import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { serverEnv } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabase } from '@/lib/supabase/server';

export type Owner = { userId: string; name: string };

/** The kitchen admin for this auth user, or null (FR-32: one role, checked on the server). */
export async function ownerFromUserId(userId: string): Promise<Owner | null> {
  const { data, error } = await createAdminClient()
    .from('admins')
    .select('user_id, name, role, active')
    .eq('user_id', userId)
    .maybeSingle();
  // A lookup failure is not "not an owner": surface it instead of signing the owner out.
  if (error) throw new Error(`Could not check the kitchen admin: ${error.message}`);
  // 'tester' exists only for the automated tests; it never acts on the live kitchen.
  const roles = serverEnv().appEnv === 'production' ? ['owner'] : ['owner', 'tester'];
  if (!data || !data.active || !roles.includes(data.role)) return null;
  return { userId: data.user_id, name: data.name };
}

/** The signed-in owner for this request, verified from the session's JWT claims. */
export async function getOwner(): Promise<Owner | null> {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  return userId ? ownerFromUserId(userId) : null;
}

/** For admin pages: the owner, or a redirect to sign in (returning here afterwards). */
export async function requireOwner(): Promise<Owner> {
  const owner = await getOwner();
  if (owner) return owner;
  const path = (await headers()).get('x-admin-path') ?? '/admin/orders';
  redirect(`/admin/login?next=${encodeURIComponent(path)}`);
}

/** For admin server actions: never trust the UI; no session means UNAUTHORIZED, not a 500. */
export function withOwner<A extends unknown[], R>(fn: (owner: Owner, ...args: A) => Promise<R>) {
  return async (...args: A): Promise<R | { ok: false; error: 'UNAUTHORIZED' }> => {
    const owner = await getOwner();
    if (!owner) return { ok: false, error: 'UNAUTHORIZED' };
    return fn(owner, ...args);
  };
}
