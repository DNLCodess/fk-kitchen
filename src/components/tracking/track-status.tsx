'use client';

import { useEffect, useRef, useState } from 'react';
import { Leaf } from '@/components/brand/leaf';
import { formatNaira } from '@/lib/money';
import { whatsappLink } from '@/lib/phone';
import type { OrderStatus } from '@/server/orders/state-machine';
import type { TrackingView } from '@/server/tracking/view-model';
import { checkPaymentAction, pendingStatusAction } from '@/app/(public)/track/actions';
import { trackEvent } from '@/lib/analytics';
import { DeliveryPanel } from './delivery-panel';
import { PostDelivery } from './post-delivery';

const DELIVERY_REFRESH_MS = 30_000;
const postJson = async (url: string, body: unknown = {}) =>
  (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json() as Promise<Record<string, unknown>>;

const POLL_MS = 10_000;
const POLL_FOR_MS = 10 * 60_000;
/** Right after returning from Paystack the payment may not show yet: keep checking briefly. */
const RETURN_POLL_FOR_MS = 2 * 60_000;

const elapsed = (since: string, now: number) => {
  const s = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const STEPS: Record<'pickup' | 'delivery', { status: OrderStatus; label: string }[]> = {
  pickup: [
    { status: 'paid', label: 'Paid' },
    { status: 'preparing', label: 'Being packed' },
    { status: 'ready', label: 'Ready for pickup' },
    { status: 'picked_up', label: 'Picked up' },
  ],
  delivery: [
    { status: 'paid', label: 'Paid' },
    { status: 'preparing', label: 'Being packed' },
    { status: 'out_for_delivery', label: 'On the way' },
    { status: 'delivered', label: 'Delivered' },
  ],
};
const ORDER: OrderStatus[] = ['paid', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'picked_up'];

function headline(v: TrackingView): { title: string; body: string } {
  switch (v.paymentState) {
    case 'awaiting':
      return {
        title: 'Waiting for your payment',
        body: "If you've already paid, it can take a moment to show here. Otherwise, finish paying to place your order.",
      };
    case 'pending_bank':
      return {
        title: 'Waiting for your bank to confirm',
        body: "This can take a few minutes for transfers and USSD. We'll update this page as soon as Paystack confirms.",
      };
    case 'failed':
      return { title: "Payment didn't go through", body: 'Nothing was charged for this attempt. You can try again from the menu.' };
    case 'expired':
      return {
        title: 'This order expired before payment arrived',
        body: "If money left your account, Paystack normally reverses it within a few hours. If it doesn't, message us and we'll sort it out.",
      };
    default:
      if (v.status === 'cancelled') return { title: 'Order cancelled', body: 'Your refund is being processed. Message us if you have questions.' };
      return { title: 'Thank you, your order is in', body: v.fulfillment === 'pickup' ? "We'll have it ready at the kitchen." : "We'll send it out as soon as it's packed." };
  }
}

export function TrackStatus({
  token,
  initial,
  check = checkPaymentAction,
  refresh = pendingStatusAction,
}: {
  token: string;
  initial: TrackingView;
  check?: (token: string) => Promise<TrackingView | null>;
  /** Re-read the order without verifying payment (delivery progress). */
  refresh?: (token: string) => Promise<TrackingView | null>;
}) {
  const [deliveryBusy, setDeliveryBusy] = useState(false);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const [view, setView] = useState(initial);
  const [polling, setPolling] = useState(false);
  const [checking, setChecking] = useState(false);
  const started = useRef(0);
  const pollFor = useRef(POLL_FOR_MS);
  const [now, setNow] = useState(() => Date.now());

  // Conversion event: fire once when an order first shows as paid (FR-44).
  useEffect(() => {
    if (view.paymentState !== 'paid') return;
    const key = `fk-purchase:${view.ref}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch {
      return;
    }
    trackEvent('purchase', { ref: view.ref });
  }, [view.paymentState, view.ref]);

  // The waiting timer for slow transfers (spec E53).
  useEffect(() => {
    if (view.paymentState !== 'pending_bank') return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [view.paymentState]);

  // Just back from Paystack and not confirmed yet: check quietly for a couple of minutes (review I5).
  useEffect(() => {
    if (initial.paymentState !== 'awaiting') return;
    started.current = Date.now();
    pollFor.current = RETURN_POLL_FOR_MS;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start polling once on arrival
    setPolling(true);
  }, [initial.paymentState]);
  const h = headline(view);
  const wa = whatsappLink(view.kitchenPhone, `Hello FK Kitchen, about order ${view.ref}.`);

  useEffect(() => {
    if (!polling || view.paymentState === 'paid') return;
    const id = setInterval(async () => {
      if (Date.now() - started.current > pollFor.current) return setPolling(false);
      try {
        const next = await check(token);
        if (next) setView(next);
      } catch {
        // keep polling; a transient failure is not the customer's problem
      }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [polling, view.paymentState, check, token]);

  const sentMoney = async () => {
    setChecking(true);
    started.current = Date.now();
    pollFor.current = POLL_FOR_MS;
    try {
      const next = await check(token);
      if (next) setView(next);
    } catch {
      // polling below keeps trying
    } finally {
      setChecking(false);
      setPolling(true);
    }
  };

  // Rider updates (FR-19): refresh while a delivery is under way.
  const deliveryActive = view.paymentState === 'paid' && view.fulfillment === 'delivery' && ['paid', 'preparing', 'ready', 'out_for_delivery'].includes(view.status);
  useEffect(() => {
    if (!deliveryActive) return;
    const id = setInterval(async () => {
      try {
        const next = await refresh(token);
        if (next) setView(next);
      } catch {
        // try again next time
      }
    }, DELIVERY_REFRESH_MS);
    return () => clearInterval(id);
  }, [deliveryActive, refresh, token]);

  const topUp = async () => {
    setDeliveryBusy(true);
    setDeliveryError(null);
    const r = await postJson(`/api/orders/${token}/top-up`).catch((): Record<string, unknown> => ({ ok: false }));
    if (r.ok && typeof r.authorizationUrl === 'string') return window.location.assign(r.authorizationUrl);
    setDeliveryBusy(false);
    setDeliveryError("We couldn't open Paystack. Try again in a moment, or message us.");
  };
  const choose = async (choice: 'pickup' | 'refund') => {
    setDeliveryBusy(true);
    setDeliveryError(null);
    const r = await postJson(`/api/orders/${token}/delivery-choice`, { choice }).catch((): Record<string, unknown> => ({ ok: false }));
    setDeliveryBusy(false);
    if (r.ok && r.order) setView(r.order as TrackingView);
    else setDeliveryError('That choice is no longer available. Refresh the page, or message us.');
  };

  const steps = STEPS[view.fulfillment];
  const reached = ORDER.indexOf(view.status);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-semibold text-ink-2">Order {view.ref}</p>
        <h1 className="mt-1 text-[28px] leading-tight">{h.title}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{h.body}</p>
      </div>

      {view.paymentState === 'awaiting' && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={sentMoney}
            disabled={checking}
            className="h-12 flex-[1_1_150px] rounded-xl border-[1.5px] border-forest px-5 text-[15px] font-semibold whitespace-nowrap text-forest disabled:opacity-70"
          >
            Check payment
          </button>
          {view.authorizationUrl && (
            <a href={view.authorizationUrl} className="flex h-12 flex-[1_1_150px] items-center justify-center rounded-xl bg-forest px-5 text-[15px] font-semibold whitespace-nowrap text-white">
              Resume payment
            </a>
          )}
        </div>
      )}

      {view.paymentState === 'pending_bank' && (
        <div className="space-y-3 rounded-2xl border border-line bg-[var(--warn-tint)] p-4">
          <button
            type="button"
            onClick={sentMoney}
            disabled={checking}
            className="h-12 w-full rounded-xl bg-forest px-5 text-[15px] font-semibold whitespace-nowrap text-white disabled:opacity-70"
          >
            I&apos;ve sent the money
          </button>
          <p className="text-[13.5px] text-[var(--warn-text)]">
            <span role="timer" aria-live="off" className="font-semibold tabular-nums">{elapsed(view.createdAt, now)}</span> since you ordered
          </p>
          <p role="status" className="text-[13.5px] text-[var(--warn-text)]">
            {checking ? 'Checking with Paystack…' : polling ? 'Still waiting. We check every 10 seconds, no need to pay again.' : 'Tap after your bank shows the debit.'}
          </p>
        </div>
      )}

      {view.paymentState === 'paid' && view.status !== 'cancelled' && (
        <ol className="space-y-3" aria-label="Order progress">
          {steps.map((s, i) => {
            const idx = ORDER.indexOf(s.status);
            const done = idx <= reached && reached >= 0;
            const current = done && (i === steps.length - 1 || ORDER.indexOf(steps[i + 1].status) > reached);
            return (
              <li key={s.status} className="flex items-center gap-3 text-[15px]">
                <Leaf variant={current ? 'current' : done ? 'default' : 'todo'} size={24} />
                <span className={done ? 'font-semibold text-ink' : 'text-ink-2'}>{s.label}</span>
              </li>
            );
          })}
        </ol>
      )}

      {view.paymentState === 'paid' && view.status !== 'cancelled' && view.fulfillment === 'delivery' && (
        <DeliveryPanel delivery={view.delivery} actionRequired={view.actionRequired} onTopUp={topUp} onChoice={choose} busy={deliveryBusy} />
      )}
      {deliveryError && (
        <p role="alert" className="text-[14px] text-[var(--danger)]">
          {deliveryError}
        </p>
      )}

      <section aria-label="Receipt" className="rounded-2xl border border-line p-4">
        <ul className="space-y-1.5 text-[15px]">
          {view.items.map((i) => (
            <li key={i.name} className="flex justify-between gap-3">
              <span>
                {i.qty} × {i.name}
              </span>
              <span>{formatNaira(i.lineTotalKobo)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-1 border-t border-line pt-3 text-[14px] text-ink-2">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatNaira(view.breakdown.subtotalKobo)}</dd></div>
          {view.breakdown.deliveryFeeKobo > 0 && (
            <div className="flex justify-between"><dt>Delivery</dt><dd>{formatNaira(view.breakdown.deliveryFeeKobo)}</dd></div>
          )}
          <div className="flex justify-between"><dt>Payment processing (Paystack)</dt><dd>{formatNaira(view.breakdown.processingFeeKobo)}</dd></div>
          <div className="flex justify-between pt-1 text-[16px] font-semibold text-ink"><dt>Total</dt><dd>{formatNaira(view.breakdown.totalKobo)}</dd></div>
        </dl>
      </section>

      {(view.status === 'delivered' || view.status === 'picked_up') && (
        <PostDelivery shareUrl="/menu" reviewUrl={process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL} />
      )}

      <a href={wa} className="flex h-12 items-center justify-center rounded-xl border-[1.5px] border-forest px-5 text-[15px] font-semibold whitespace-nowrap text-forest">
        Message us on WhatsApp
      </a>
    </div>
  );
}
