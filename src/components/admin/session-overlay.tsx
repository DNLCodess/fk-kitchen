'use client';

import { LoginForm, type SignInState } from './login-form';

/** Sign-in over the still-mounted board when the session expires (E34); resumes in place. */
export function SessionOverlay({
  signIn,
  refresh,
}: {
  signIn: (prev: SignInState, form: FormData) => Promise<SignInState>;
  refresh: () => Promise<void>;
}) {
  return (
    <div role="dialog" aria-modal="true" aria-label="Sign in again" className="fixed inset-0 z-[70] overflow-y-auto bg-white/95 px-5 pt-14 backdrop-blur-sm">
      <div className="mx-auto max-w-md">
        <h2 className="text-[28px]">Sign in again</h2>
        <p className="mt-1 mb-6 text-[17px] text-[var(--owner-ink-2)]">Your session ended. Your orders are safe; sign in to carry on.</p>
        <LoginForm
          next="/admin/orders"
          action={async (prev, form) => {
            const r = await signIn(prev, form);
            if (!r.error) await refresh();
            return r;
          }}
        />
      </div>
    </div>
  );
}
