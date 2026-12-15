'use client';

import Link from 'next/link';
import { formatNaira } from '@/lib/money';
import { nextAction } from '@/server/admin/next-action';
import type { BoardOrder } from '@/server/admin/orders';
import { timeOf } from './labels';

/** One order on the board: big ref, items, one big action (mockup screens-4). */
export function OrderCard({ order, busy, onAdvance, isNew }: { order: BoardOrder; busy: boolean; onAdvance: () => void; isNew?: boolean }) {
  const next = nextAction(order);
  // E25: the rider is on the way before the food is ready.
  const arriving = order.delivery?.status === 'rider_assigned' && (order.status === 'paid' || order.status === 'preparing');
  return (
    <article
      aria-label={`Order ${order.ref}`}
      className={`rounded-[18px] bg-white p-4 ${isNew ? 'border-[2.5px] border-[var(--gold-deep)] shadow-[0_0_0_4px_rgba(247,200,119,.35)]' : 'border-[1.5px] border-line'}`}
    >
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <Link href={`/admin/orders/${order.id}`} className="font-[family-name:var(--font-display)] text-[24px] font-extrabold">
          {order.ref}
        </Link>
        <span className="text-[16px] text-[var(--owner-ink-2)] tabular-nums">{timeOf(order.paidAt ?? order.createdAt)}</span>
      </div>
      <ul className="mb-2 text-[19px] leading-snug">
        {order.items.map((i) => (
          <li key={`${i.name}-${i.qty}`}>
            {i.qty} × {i.name}
          </li>
        ))}
      </ul>
      <p className="mb-3 text-[16px] text-[var(--owner-ink-2)]">
        {order.customerName} · {order.fulfillment === 'pickup' ? 'Pickup' : 'Delivery'} · {formatNaira(order.totalKobo)}
      </p>
      {arriving && (
        <p className="mb-3 rounded-xl bg-[var(--warn-tint)] px-3 py-2 text-[17px] font-semibold text-[#4A2E00]">
          Rider arriving{order.delivery?.riderName ? ` · ${order.delivery.riderName}` : ''}
        </p>
      )}
      {next && (
        <button
          type="button"
          disabled={busy}
          onClick={onAdvance}
          className="h-14 w-full rounded-2xl bg-forest text-[17px] font-semibold whitespace-nowrap text-white disabled:opacity-60"
        >
          {busy ? 'Saving…' : next.label}
        </button>
      )}
    </article>
  );
}
