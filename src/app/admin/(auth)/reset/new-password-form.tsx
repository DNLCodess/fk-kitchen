'use client';

import { useActionState } from 'react';
import { setNewPasswordAction, type NewPasswordState } from './actions';

export function NewPasswordForm({ tokenHash }: { tokenHash: string }) {
  const [state, submit, pending] = useActionState<NewPasswordState, FormData>(setNewPasswordAction, { error: null });
  return (
    <form action={submit} className="mt-6 space-y-5">
      <input type="hidden" name="token_hash" value={tokenHash} />
      <div>
        <label htmlFor="password" className="mb-2 block text-[16px] font-semibold">New password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required className="h-14 w-full rounded-xl border-[1.5px] border-line px-4 text-[18px]" />
      </div>
      {state.error && <p role="alert" className="rounded-xl bg-[var(--danger-tint)] px-4 py-3 text-[16px] text-[var(--danger)]">{state.error}</p>}
      <button type="submit" disabled={pending} className="h-14 w-full rounded-2xl bg-forest text-[17px] font-semibold whitespace-nowrap text-white disabled:opacity-70">
        {pending ? 'Saving…' : 'Save and sign in'}
      </button>
    </form>
  );
}
