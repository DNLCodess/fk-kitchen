'use client';

import { useState } from 'react';
import { formatNaira } from '@/lib/money';
import { computeRefundAmount, type RefundFault } from '@/server/payments/refund-amount';

const FAULTS: { fault: RefundFault; label: string; hint: string }[] = [
  { fault: 'customer', label: 'Customer asked to cancel', hint: 'Refund the order minus the Paystack fee (Paystack keeps its fee).' },
  { fault: 'kitchen', label: 'We ran out or made a mistake', hint: 'Refund everything the customer paid.' },
  { fault: 'provider', label: 'Rider or delivery problem', hint: 'Refund everything; note it for the delivery company.' },
];

const toNaira = (kobo: number) => String(kobo / 100);

export type CancelSubmit = { fault: RefundFault; amountKobo: number; reason: string };

/** Cancel and refund, pre-filled by the fault-based policy (FR-15, mockup screens-4). */
export function CancelRefundForm({
  order,
  onSubmit,
  busy = false,
  mode = 'cancel',
}: {
  order: { id: string; ref: string; version: number; totalKobo: number; processingFeeKobo: number; refundedKobo: number };
  onSubmit: (s: CancelSubmit) => void;
  busy?: boolean;
  /** 'refund': the order is already cancelled; only refund it. */
  mode?: 'cancel' | 'refund';
}) {
  const [fault, setFault] = useState<RefundFault>('kitchen');
  const max = computeRefundAmount(order, fault, order.refundedKobo);
  const [amount, setAmount] = useState(toNaira(computeRefundAmount(order, 'kitchen', order.refundedKobo)));
  const kobo = Math.round(Number(amount) * 100);
  const valid = Number.isFinite(kobo) && kobo >= 0 && kobo <= max;
  const chosen = FAULTS.find((f) => f.fault === fault)!;

  return (
    <form
      className="space-y-5 pb-28"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSubmit({ fault, amountKobo: kobo, reason: chosen.label });
      }}
    >
      <fieldset className="space-y-3">
        <legend className="mb-2 text-[19px] font-semibold">Why is it being cancelled?</legend>
        {FAULTS.map((f) => (
          <label
            key={f.fault}
            className={`flex cursor-pointer gap-3 rounded-2xl border-[1.5px] p-4 text-[17px] ${fault === f.fault ? 'border-forest bg-[var(--leaf-tint)]' : 'border-line'}`}
          >
            <input
              type="radio"
              name="fault"
              value={f.fault}
              checked={fault === f.fault}
              onChange={() => {
                setFault(f.fault);
                setAmount(toNaira(computeRefundAmount(order, f.fault, order.refundedKobo)));
              }}
              className="mt-1 h-5 w-5"
            />
            <span>
              <b className="block">{f.label}</b>
              <span className="text-[16px] text-[var(--owner-ink-2)]">{f.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div>
        <label htmlFor="refund-amount" className="mb-2 block text-[17px] font-semibold">
          Refund amount (₦)
        </label>
        <input
          id="refund-amount"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-invalid={!valid || undefined}
          aria-describedby="refund-hint"
          className="h-14 w-full rounded-xl border-[1.5px] border-line px-4 text-[20px] tabular-nums"
        />
        <p id="refund-hint" role={valid ? undefined : 'alert'} className={`mt-1 text-[16px] ${valid ? 'text-[var(--owner-ink-2)]' : 'text-[var(--danger)]'}`}>
          {valid ? `Customer paid ${formatNaira(order.totalKobo)}.` : `The refund can be at most ${formatNaira(max)}.`}
        </p>
      </div>

      <div className="fixed inset-x-0 bottom-[76px] z-30 border-t border-line bg-white px-4 py-3">
        <button
          type="submit"
          disabled={!valid || busy}
          className="mx-auto block h-14 w-full max-w-xl rounded-2xl bg-[var(--danger)] text-[17px] font-semibold whitespace-nowrap text-white disabled:opacity-50"
        >
          {mode === 'refund'
            ? `Refund ${formatNaira(valid ? kobo : 0)}`
            : kobo > 0
              ? `Cancel and refund ${formatNaira(valid ? kobo : 0)}`
              : 'Cancel without refund'}
        </button>
      </div>
    </form>
  );
}
