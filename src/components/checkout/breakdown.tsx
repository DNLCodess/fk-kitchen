import { formatNaira } from '@/lib/money';
import type { Breakdown } from '@/server/checkout/checkout';

/** Every line visible before paying, including Paystack's fee (spec FR-8). */
export function BreakdownTable({ breakdown }: { breakdown: Breakdown }) {
  return (
    <div className="rounded-2xl border border-line p-4">
      <ul className="space-y-1.5 text-[15px]">
        {breakdown.lines.map((l) => (
          <li key={l.itemId} className="flex justify-between gap-3">
            <span>
              {l.quantity} × {l.name}
            </span>
            <span>{formatNaira(l.lineTotalKobo)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-1 border-t border-line pt-3 text-[14px] text-ink-2">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatNaira(breakdown.subtotalKobo)}</dd></div>
        {breakdown.deliveryFeeKobo > 0 && (
          <div className="flex justify-between"><dt>Delivery</dt><dd>{formatNaira(breakdown.deliveryFeeKobo)}</dd></div>
        )}
        <div className="flex justify-between"><dt>Payment processing (Paystack)</dt><dd>{formatNaira(breakdown.processingFeeKobo)}</dd></div>
        <div className="flex justify-between pt-1 text-[17px] font-semibold text-ink"><dt>Total</dt><dd>{formatNaira(breakdown.totalKobo)}</dd></div>
      </dl>
    </div>
  );
}
