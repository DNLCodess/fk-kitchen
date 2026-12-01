'use client';

import { useActionState, useState } from 'react';
import { resetPasswordAction, type ResetState } from './actions';

export function ForgotPassword() {
  const [open, setOpen] = useState(false);
  const [state, submit, pending] = useActionState<ResetState, FormData>(resetPasswordAction, { message: null });
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="h-12 w-full text-[16px] font-semibold text-forest">
        Forgot password?
      </button>
    );
  }
  return (
    <div className="space-y-3 rounded-2xl bg-soft p-4">
      <form action={submit} className="space-y-3">
        <label htmlFor="reset-email" className="block text-[16px] font-semibold">Your email</label>
        <input id="reset-email" name="email" type="email" required className="h-14 w-full rounded-xl border-[1.5px] border-line px-4 text-[18px]" />
        <button type="submit" disabled={pending} className="h-12 w-full rounded-xl border-[1.5px] border-forest text-[16px] font-semibold whitespace-nowrap text-forest">
          Send reset link
        </button>
      </form>
      {state.message && <p role="status" className="text-[16px]">{state.message}</p>}
    </div>
  );
}
