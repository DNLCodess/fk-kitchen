'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { serverEnv } from '@/lib/env';
import { createServerSupabase } from '@/lib/supabase/server';
import { ownerFromUserId } from '@/server/auth/owner';
import { safeNext } from '@/server/auth/proxy-rules';
import { rateLimit } from '@/server/security/rate-limit';
import { clientIp } from '@/server/security/request';
import type { SignInState } from '@/components/admin/login-form';

const WRONG = "That email and password don't match. Try again or reset your password.";

export async function signInAction(_prev: SignInState, form: FormData): Promise<SignInState> {
  const limit = await rateLimit(`signin:${clientIp(await headers())}`, 10, 600);
  if (!limit.ok) return { error: 'Too many tries. Wait a few minutes and try again.' };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(form.get('email') ?? '').trim(),
    password: String(form.get('password') ?? ''),
  });
  if (error || !data.user) return { error: WRONG };
  // Only the kitchen's admins may use the dashboard; anyone else is signed straight back out.
  let owner;
  try {
    owner = await ownerFromUserId(data.user.id);
  } catch {
    return { error: "We couldn't check your account just now. Try again in a moment." };
  }
  if (!owner) {
    await supabase.auth.signOut();
    return { error: WRONG };
  }
  redirect(safeNext(String(form.get('next') ?? '')));
}

/** Same check as signInAction, without leaving the page (sign-in over the board, E34). */
export async function signInInlineAction(_prev: SignInState, form: FormData): Promise<SignInState> {
  const limit = await rateLimit(`signin:${clientIp(await headers())}`, 10, 600);
  if (!limit.ok) return { error: 'Too many tries. Wait a few minutes and try again.' };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(form.get('email') ?? '').trim(),
    password: String(form.get('password') ?? ''),
  });
  if (error || !data.user) return { error: WRONG };
  let owner;
  try {
    owner = await ownerFromUserId(data.user.id);
  } catch {
    return { error: "We couldn't check your account just now. Try again in a moment." };
  }
  if (!owner) {
    await supabase.auth.signOut();
    return { error: WRONG };
  }
  return { error: null };
}

export type ResetState = { message: string | null };

/** "Forgot password?": same answer whether or not the email exists (no account enumeration). */
export async function resetPasswordAction(_prev: ResetState, form: FormData): Promise<ResetState> {
  const limit = await rateLimit(`reset:${clientIp(await headers())}`, 5, 600);
  if (limit.ok) {
    const supabase = await createServerSupabase();
    await supabase.auth.resetPasswordForEmail(String(form.get('email') ?? '').trim(), {
      redirectTo: `${serverEnv().siteUrl}/admin/reset`,
    });
  }
  return { message: "If that email is registered, we've sent a reset link. It can take a minute to arrive." };
}
