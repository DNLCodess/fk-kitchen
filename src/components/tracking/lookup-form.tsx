'use client';

import { useActionState } from 'react';
import { lookupOrderAction, type LookupState } from '@/app/(public)/track/actions';

export function LookupForm() {
  const [state, action, pending] = useActionState<LookupState, FormData>(lookupOrderAction, { error: null });
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="phone" className="mb-1.5 block text-sm font-semibold">Phone number</label>
        <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required className="h-12 w-full rounded-xl border-[1.5px] border-line px-3.5 text-[16px]" />
      </div>
      <div>
        <label htmlFor="ref" className="mb-1.5 block text-sm font-semibold">Order number</label>
        <input id="ref" name="ref" required placeholder="FK-4M8D" autoCapitalize="characters" className="h-12 w-full rounded-xl border-[1.5px] border-line px-3.5 text-[16px] uppercase" />
      </div>
      {state.error && (
        <p role="alert" className="rounded-xl bg-[var(--danger-tint)] px-3.5 py-3 text-[14px] text-[var(--danger)]">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="h-12 w-full rounded-xl bg-forest text-[15px] font-semibold whitespace-nowrap text-white disabled:opacity-70">
        {pending ? 'Finding your order…' : 'Find my order'}
      </button>
    </form>
  );
}
