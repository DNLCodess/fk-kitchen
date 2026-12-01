'use server';

import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';

export type NewPasswordState = { error: string | null };

/** Called from the emailed recovery link: verify it, then set the new password. */
export async function setNewPasswordAction(_prev: NewPasswordState, form: FormData): Promise<NewPasswordState> {
  const password = String(form.get('password') ?? '');
  if (password.length < 10) return { error: 'Use at least 10 characters.' };
  const supabase = await createServerSupabase();
  const tokenHash = String(form.get('token_hash') ?? '');
  if (tokenHash) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
    if (error) return { error: 'This reset link has expired. Ask for a new one from the sign-in page.' };
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: "We couldn't change the password. Ask for a new reset link and try again." };
  redirect('/admin/orders');
}
