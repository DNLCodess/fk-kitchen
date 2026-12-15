'use client';

import Link from 'next/link';
import { formatNaira } from '@/lib/money';
import { formatPhoneForDisplay, whatsappLink } from '@/lib/phone';
import { nextAction } from '@/server/admin/next-action';
import type { OrderDetail } from '@/server/admin/orders';
import type { OrderStatus } from '@/server/orders/state-machine';
import { AdminDeliveryPanel } from './delivery-panel';
import { ATTENTION_LABEL, STATUS_LABEL, timeOf } from './labels';

const CANCELLABLE: OrderStatus[] = ['paid', 'preparing', 'ready', 'out_for_delivery'];
const btn = 'flex h-14 flex-[1_1_140px] items-center justify-center rounded-2xl px-4 text-[17px] font-semibold whitespace-nowrap';

export function OrderDetailView({
  order,
  onAdvance,
  onResolve,
  busy = false,
  delivery,
}: {
  order: OrderDetail;
  onAdvance: (to: OrderStatus, expectedVersion: number) => void;
  /** Clear the Needs-attention flag: 'cook' keeps a late payment as a normal order. */
  onResolve?: (action: 'dismiss' | 'cook') => void;
  busy?: boolean;
  /** Delivery exception actions; the panel shows without them, read-only. */
  delivery?: { onRetry: (mode: 'provider' | 'manual') => void; onPickup: () => void; onSendLink: () => void; onRedeliver: () => void };
}) {
  const next = nextAction(order);
  const refunded = order.refunds.filter((r) => r.status !== 'failed').reduce((s, r) => s + r.amountKobo, 0);
  const canRefund = order.status === 'cancelled' && order.payment?.status === 'success' && refunded < order.totalKobo;
  const wa = whatsappLink(order.customerPhone, `Hello ${order.customerName}, this is FK Kitchen about order ${order.ref}.`);
  return (
    <div className="space-y-6 pb-44">
      <header>
        <p className="text-[16px] font-semibold text-[var(--owner-ink-2)]">{STATUS_LABEL[order.status]}</p>
        <h1 className="text-[34px] leading-tight">{order.ref}</h1>
        <p className="text-[16px] text-[var(--owner-ink-2)]">
          {order.fulfillment === 'pickup' ? 'Pickup' : 'Delivery'} · ordered {timeOf(order.createdAt)}
        </p>
      </header>

      {order.attention && (
        <div className="rounded-2xl border-[1.5px] border-[#E9C98A] bg-[var(--warn-tint)] p-4 text-[17px] text-[#4A2E00]">
          <b className="block">{ATTENTION_LABEL[order.attention] ?? 'Needs your attention'}</b>
          {order.attentionNote}
          {onResolve && (
            <div className="mt-3 flex flex-wrap gap-2">
              {order.attention === 'late_payment' && (
                <button type="button" disabled={busy} onClick={() => onResolve('cook')} className={`${btn} bg-forest text-white`}>
                  Cook it
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => onResolve('dismiss')} className={`${btn} border-[1.5px] border-[#4A2E00] text-[#4A2E00]`}>
                Mark as handled
              </button>
            </div>
          )}
        </div>
      )}

      {order.fulfillment === 'delivery' && (
        <AdminDeliveryPanel
          delivery={order.delivery}
          dropoff={order.dropoff}
          trackingUrl={order.trackingUrl}
          attention={order.attention}
          busy={busy}
          onRetry={delivery?.onRetry ?? (() => {})}
          onPickup={delivery?.onPickup ?? (() => {})}
          onSendLink={delivery?.onSendLink ?? (() => {})}
          onRedeliver={delivery?.onRedeliver ?? (() => {})}
        />
      )}

      <section aria-label="Items" className="rounded-2xl border-[1.5px] border-line p-4">
        <ul className="space-y-1 text-[20px] leading-snug">
          {order.items.map((i) => (
            <li key={`${i.name}-${i.qty}`}>
              {i.qty} × {i.name}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[17px] font-semibold">Total paid {formatNaira(order.totalKobo)}</p>
      </section>

      <section aria-label="Customer" className="space-y-3">
        <p className="text-[19px] font-semibold">{order.customerName}</p>
        <p className="text-[17px] text-[var(--owner-ink-2)]">{formatPhoneForDisplay(order.customerPhone)}</p>
        <div className="flex flex-wrap gap-2">
          <a href={`tel:${order.customerPhone}`} className={`${btn} border-[1.5px] border-forest text-forest`}>
            Call
          </a>
          <a href={wa} className={`${btn} border-[1.5px] border-forest text-forest`}>
            WhatsApp
          </a>
        </div>
      </section>

      {order.payment && (
        <section aria-label="Payment" className="text-[17px]">
          <p className="font-semibold">{order.payment.status === 'success' ? `Paid by ${order.payment.channel ?? 'Paystack'}` : 'Payment not confirmed'}</p>
          <p className="text-[15px] text-[var(--owner-ink-2)]">Paystack reference {order.payment.reference}</p>
          {order.refunds.map((r) => (
            <p key={r.createdAt} className="mt-1">
              Refund {formatNaira(r.amountKobo)} · {r.status === 'processed' ? 'sent' : r.status === 'failed' ? 'failed' : 'in progress'}
            </p>
          ))}
        </section>
      )}

      <section aria-label="History">
        <h2 className="mb-2 text-[20px]">History</h2>
        <ol className="space-y-1.5 text-[17px]">
          {order.events.map((e) => (
            <li key={`${e.to}-${e.at}`} className="flex justify-between gap-3">
              <span>{STATUS_LABEL[e.to]}</span>
              <span className="text-[var(--owner-ink-2)] tabular-nums">{timeOf(e.at)}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="fixed inset-x-0 bottom-[76px] z-30 border-t border-line bg-white px-4 pt-3 pb-3">
        <div className="mx-auto flex max-w-xl flex-wrap gap-2">
          {next && (
            <button type="button" disabled={busy} onClick={() => onAdvance(next.to, order.version)} className={`${btn} bg-forest text-white disabled:opacity-70`}>
              {next.label}
            </button>
          )}
          {canRefund && (
            <Link href={`/admin/orders/${order.id}/refund`} className={`${btn} bg-forest text-white`}>
              Refund
            </Link>
          )}
          {CANCELLABLE.includes(order.status) && (
            <Link href={`/admin/orders/${order.id}/cancel`} className={`${btn} flex-[0_1_160px] border-[1.5px] border-line text-ink`}>
              Cancel order
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
