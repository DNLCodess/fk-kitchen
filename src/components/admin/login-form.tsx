'use client';

import { useActionState } from 'react';

export type SignInState = { error: string | null };

export function LoginForm({
  action,
  next,
  onForgot,
}: {
  action: (prev: SignInState, form: FormData) => Promise<SignInState>;
  next: string;
  onForgot?: React.ReactNode;
}) {
  const [state, submit, pending] = useActionState(action, { error: null });
  const field = 'h-14 w-full rounded-xl border-[1.5px] border-line px-4 text-[18px]';
  return (
    <form action={submit} className="space-y-5">
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="email" className="mb-2 block text-[16px] font-semibold">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" required className={field} />
      </div>
      <div>
        <label htmlFor="password" className="mb-2 block text-[16px] font-semibold">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className={field} />
      </div>
      {state.error && (
        <p role="alert" className="rounded-xl bg-[var(--danger-tint)] px-4 py-3 text-[16px] text-[var(--danger)]">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="h-14 w-full rounded-2xl bg-forest text-[17px] font-semibold whitespace-nowrap text-white disabled:opacity-70">
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
      {onForgot}
    </form>
  );
}
