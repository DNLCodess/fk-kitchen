'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useCart } from '@/components/cart/cart-provider';
import { cartLines } from '@/lib/cart';
import { formatNaira } from '@/lib/money';
import { normalizeNigerianPhone, whatsappLink } from '@/lib/phone';
import type { MenuItem } from '@/server/catalog/types';
import type { Breakdown, CheckoutError, CheckoutResult } from '@/server/checkout/checkout';
import { CHECKOUT_ATTEMPT_KEY, clearCheckoutAttempt, clearPending, readPending, savePending, type PendingPayment } from '@/components/payment/storage';
import { trackEvent } from '@/lib/analytics';
import { BreakdownTable } from './breakdown';
import { DeliveryStep, type DeliveryChoice, type LocateResult, type QuoteResult } from './delivery-step';

export type PreviewFn = (input: { items: { id: string; qty: number }[]; fulfillment: 'pickup' | 'delivery'; quoteId?: string }) => Promise<{ ok: true; breakdown: Breakdown } | CheckoutError>;
type Point = { lat: number; lng: number };

const postJson = async <T,>(url: string, body: unknown): Promise<T> =>
  (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json() as Promise<T>;
const defaultLocate = (address: string) => postJson<LocateResult>('/api/checkout/locate', { address });
const defaultQuote = (input: { items: { id: string; qty: number }[]; address: string; lat: number; lng: number }) => postJson<QuoteResult>('/api/checkout/quote', input);

type Details = { name: string; phone: string; email: string };
type Step =
  | { kind: 'details' }
  | { kind: 'review'; breakdown: Breakdown }
  | { kind: 'price_changed'; from: Breakdown; to: Breakdown; title?: string }
  | { kind: 'error'; error: CheckoutError };

const ATTEMPT_KEY = CHECKOUT_ATTEMPT_KEY;

/** One idempotency key per checkout attempt, reused for retries and double taps (spec E4). */
function attemptKey(signature: string): string {
  try {
    const saved = JSON.parse(sessionStorage.getItem(ATTEMPT_KEY) ?? 'null') as { key: string; sig: string } | null;
    if (saved?.sig === signature) return saved.key;
    const key = crypto.randomUUID();
    sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify({ key, sig: signature }));
    return key;
  } catch {
    return crypto.randomUUID();
  }
}

export function CheckoutFlow({
  menu,
  isOpen,
  closedMessage,
  kitchenAddress,
  kitchenPhone,
  prepMinutes,
  preview,
  onRedirect = (url) => window.location.assign(url),
  kitchen = null,
  locate = defaultLocate,
  quote = defaultQuote,
}: {
  menu: MenuItem[];
  isOpen: boolean;
  closedMessage: string | null;
  kitchenAddress: string;
  kitchenPhone: string;
  prepMinutes: number;
  preview: PreviewFn;
  onRedirect?: (url: string, result: Extract<CheckoutResult, { ok: true }>) => void;
  /** The kitchen's pin: where the map opens when an address can't be found. */
  kitchen?: Point | null;
  locate?: (address: string) => Promise<LocateResult>;
  quote?: (input: { items: { id: string; qty: number }[]; address: string; lat: number; lng: number }) => Promise<QuoteResult>;
}) {
  const { cart, ready, fulfillmentOptions, setMode } = useCart();
  const [delivery, setDelivery] = useState<DeliveryChoice | null>(null);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const [details, setDetails] = useState<Details>({ name: '', phone: '', email: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof Details, string>>>({});
  const [step, setStep] = useState<Step>({ kind: 'details' });
  const [busy, setBusy] = useState(false);
  const [inProgress, setInProgress] = useState<PendingPayment | null>(null);
  const inFlight = useRef(false);

  // Paying twice is the costliest mistake (E50): warn if this device is mid-payment.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read device storage once after mount
    setInProgress(readPending());
  }, []);

  // Conversion event: the customer reached checkout (FR-44).
  useEffect(() => {
    trackEvent('begin_checkout');
  }, []);

  const { orderable, unavailable } = cartLines(cart, menu);
  const items = orderable.map((l) => ({ id: l.id, qty: l.quantity }));
  const fulfillment = cart.fulfillment;
  const wa = whatsappLink(kitchenPhone, 'Hello FK Kitchen, I need help with my order.');

  if (!ready) return <p className="text-ink-2">Loading your cart…</p>;
  if (!isOpen) return <Notice title="We're closed right now" body={closedMessage ?? 'Ordering is paused.'} wa={wa} />;
  if (items.length === 0 || unavailable.length > 0) {
    return (
      <Notice
        title={items.length === 0 ? 'Your cart is empty' : 'Some items just sold out'}
        body={items.length === 0 ? 'Add something from the menu first.' : 'Remove them from your cart, then come back to pay.'}
        wa={wa}
      />
    );
  }

  if (inProgress && step.kind === 'details') {
    return (
      <div className="space-y-4">
        <h1 className="text-[28px] leading-tight">You have a payment in progress for {inProgress.ref}</h1>
        <p className="text-[15px] text-ink-2">Check it before paying again, so you&apos;re not charged twice.</p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/track/${inProgress.token}`} className="flex h-12 flex-[1_1_150px] items-center justify-center rounded-xl bg-forest px-4 text-[15px] font-semibold whitespace-nowrap text-white">
            Check payment
          </Link>
          <button
            type="button"
            onClick={() => {
              clearPending();
              clearCheckoutAttempt();
              setInProgress(null);
            }}
            className="h-12 flex-[1_1_150px] rounded-xl border-[1.5px] border-forest px-4 text-[15px] font-semibold whitespace-nowrap text-forest"
          >
            Start a new order
          </button>
        </div>
      </div>
    );
  }

  const review = async () => {
    const e: typeof errors = {};
    if (details.name.trim().length < 2) e.name = 'Enter your name so we know whose order it is.';
    if (!normalizeNigerianPhone(details.phone)) e.phone = 'Enter a Nigerian phone number, e.g. 0905 944 5993.';
    if (details.email.trim() && !/^\S+@\S+\.\S+$/.test(details.email.trim())) e.email = 'Check the email address, or leave it empty.';
    setErrors(e);
    const firstInvalid = (['name', 'phone', 'email'] as const).find((k) => e[k]);
    if (firstInvalid) {
      // Move focus to the first field to fix (after the error renders), so keyboard and
      // screen-reader users land on it.
      setTimeout(() => document.getElementById(firstInvalid)?.focus(), 0);
      return;
    }
    if (fulfillment === 'delivery' && !delivery) {
      setDeliveryError('Confirm your pin on the map to get the delivery price.');
      setTimeout(() => document.getElementById('delivery-address')?.focus(), 0);
      return;
    }
    setBusy(true);
    const r = await preview(fulfillment === 'delivery' ? { items, fulfillment, quoteId: delivery!.quoteId } : { items, fulfillment });
    setBusy(false);
    setStep(r.ok ? { kind: 'review', breakdown: r.breakdown } : { kind: 'error', error: r });
  };

  const pay = async (expected: Breakdown) => {
    if (inFlight.current) return; // double tap
    inFlight.current = true;
    setBusy(true);
    try {
      const quoteId = fulfillment === 'delivery' ? delivery?.quoteId : undefined;
      const signature = JSON.stringify({ items, fulfillment, d: details.phone, q: quoteId });
      const send = async () => {
        const res = await fetch('/api/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            idempotencyKey: attemptKey(signature),
            items,
            customer: { name: details.name, phone: details.phone, email: details.email || undefined },
            fulfillment,
            quoteId,
            deliveryNotes: fulfillment === 'delivery' ? delivery?.notes || undefined : undefined,
            expectedTotalKobo: expected.totalKobo,
          }),
        });
        return (await res.json()) as CheckoutResult;
      };
      let r = await send();
      // An earlier tap is still opening Paystack for this order: wait and ask again (same key).
      for (let tries = 0; !r.ok && r.error === 'PAYMENT_STARTING' && tries < 5; tries++) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        r = await send();
      }
      // The saved key belongs to a paid or expired order: forget it and pay as a new attempt.
      if (!r.ok && r.error === 'ATTEMPT_STALE') {
        clearCheckoutAttempt();
        r = await send();
      }
      if (r.ok) {
        // Remember the order on the device first: the browser may be killed in the bank app (FR-14a).
        if (r.trackingToken) savePending({ ref: r.orderRef, token: r.trackingToken, authorizationUrl: r.authorizationUrl, at: Date.now() });
        return onRedirect(r.authorizationUrl, r);
      }
      if (r.error === 'PRICE_CHANGED') setStep({ kind: 'price_changed', from: expected, to: r.breakdown });
      else if (r.error === 'QUOTE_EXPIRED' && r.newQuote && delivery) {
        // The company's price moved while the customer was checking out (§11.2): show it, then confirm.
        const next = { ...delivery, quoteId: r.newQuote.quoteId, feeKobo: r.newQuote.feeKobo, etaMin: r.newQuote.etaMin };
        setDelivery(next);
        const p = await preview({ items, fulfillment, quoteId: next.quoteId });
        setStep(p.ok ? { kind: 'price_changed', from: expected, to: p.breakdown, title: 'The delivery price changed' } : { kind: 'error', error: p });
      } else {
        if (r.error === 'QUOTE_EXPIRED') setDelivery(null);
        setStep({ kind: 'error', error: r });
      }
    } catch {
      setStep({ kind: 'error', error: { ok: false, error: 'PAYMENT_PROVIDER_DOWN' } });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  if (step.kind === 'review') {
    return (
      <div className="space-y-4">
        <h1 className="text-[28px] leading-tight">Check and pay</h1>
        <p className="text-[15px] text-ink-2">
          {fulfillment === 'pickup'
            ? `Pickup at ${kitchenAddress}. Ready about ${prepMinutes} min after you pay.`
            : `Delivery to ${delivery?.address}. About ${delivery?.etaMin} min after you pay.`}
        </p>
        <BreakdownTable breakdown={step.breakdown} />
        <PayButton total={step.breakdown.totalKobo} busy={busy} onPay={() => pay(step.breakdown)} />
        <button type="button" onClick={() => setStep({ kind: 'details' })} className="h-11 w-full text-[15px] font-semibold text-forest">
          Change details
        </button>
        <p className="text-center text-[12.5px] text-ink-2">Payments are processed securely by Paystack.</p>
      </div>
    );
  }

  if (step.kind === 'price_changed') {
    return (
      <div className="space-y-4">
        <h1 className="text-[28px] leading-tight">{step.title ?? 'The price changed'}</h1>
        <p className="text-[15px] text-ink-2">Nothing has been charged. A price was updated while you were checking out, so here&apos;s the new total.</p>
        <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-line p-4 text-[15px]">
          <dt className="text-ink-2">Before</dt>
          <dd className="text-right line-through">{formatNaira(step.from.totalKobo)}</dd>
          <dt className="font-semibold">Now</dt>
          <dd className="text-right font-semibold">{formatNaira(step.to.totalKobo)}</dd>
        </dl>
        <BreakdownTable breakdown={step.to} />
        <PayButton total={step.to.totalKobo} busy={busy} onPay={() => pay(step.to)} />
        <Link href="/" className="flex h-11 items-center justify-center text-[15px] font-semibold text-forest">
          Back to the menu
        </Link>
      </div>
    );
  }

  if (step.kind === 'error') return <ErrorView error={step.error} wa={wa} onBack={() => setStep({ kind: 'details' })} />;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void review();
      }}
      noValidate
    >
      <h1 className="text-[28px] leading-tight">Your details</h1>
      <p className="text-[15px] text-ink-2">No account needed.</p>
      <Field id="name" label="Full name" value={details.name} error={errors.name} autoComplete="name" onChange={(v) => setDetails({ ...details, name: v })} />
      <Field id="phone" label="Phone number" type="tel" inputMode="tel" autoComplete="tel" value={details.phone} error={errors.phone} hint="The kitchen uses this to reach you." onChange={(v) => setDetails({ ...details, phone: v })} />
      <Field id="email" label="Email (optional)" type="email" autoComplete="email" value={details.email} error={errors.email} hint="For your Paystack receipt." onChange={(v) => setDetails({ ...details, email: v })} />
      {fulfillmentOptions.includes('pickup') && fulfillment === 'pickup' && (
        <div className="rounded-2xl bg-soft p-4">
          <p className="text-sm font-semibold">Pickup</p>
          <p className="mt-1 text-[15px]">{kitchenAddress}</p>
          <p className="mt-1 text-[13.5px] text-ink-2">Ready about {prepMinutes} min after you pay.</p>
        </div>
      )}
      {fulfillmentOptions.includes('delivery') && fulfillment === 'delivery' && (
        <>
          <DeliveryStep
            kitchen={kitchen}
            locate={locate}
            quote={(at) => quote({ items, ...at })}
            onQuoted={(q) => {
              setDelivery(q);
              if (q) setDeliveryError(null);
            }}
            onPickup={() => setMode('pickup')}
            pickupAvailable={fulfillmentOptions.includes('pickup')}
          />
          {deliveryError && (
            <p role="alert" className="text-[13px] text-[var(--danger)]">
              {deliveryError}
            </p>
          )}
        </>
      )}
      <p className="text-[12.5px] text-ink-2">We use your details only to prepare and hand over your order.</p>
      <button type="submit" disabled={busy} className="h-12 w-full rounded-xl bg-forest text-[15px] font-semibold whitespace-nowrap text-white disabled:opacity-70">
        Review order
      </button>
    </form>
  );
}

function Field(props: {
  id: string;
  label: string;
  value: string;
  error?: string;
  hint?: string;
  type?: string;
  inputMode?: 'tel' | 'email' | 'text';
  autoComplete?: string;
  onChange: (v: string) => void;
}) {
  const describedBy = props.error ? `${props.id}-error` : props.hint ? `${props.id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={props.id} className="mb-1.5 block text-sm font-semibold">
        {props.label}
      </label>
      <input
        id={props.id}
        type={props.type ?? 'text'}
        inputMode={props.inputMode}
        autoComplete={props.autoComplete}
        value={props.value}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(e) => props.onChange(e.target.value)}
        className={`h-12 w-full rounded-xl border-[1.5px] px-3.5 text-[16px] ${props.error ? 'border-[var(--danger)]' : 'border-line'}`}
      />
      {props.error ? (
        <p id={`${props.id}-error`} role="alert" className="mt-1 text-[13px] text-[var(--danger)]">
          {props.error}
        </p>
      ) : props.hint ? (
        <p id={`${props.id}-hint`} className="mt-1 text-[13px] text-ink-2">{props.hint}</p>
      ) : null}
    </div>
  );
}

function PayButton({ total, busy, onPay }: { total: number; busy: boolean; onPay: () => void }) {
  return (
    <button
      type="button"
      onClick={onPay}
      disabled={busy}
      aria-busy={busy}
      className="h-12 w-full rounded-xl bg-forest text-[15px] font-semibold whitespace-nowrap text-white disabled:opacity-70"
    >
      {busy ? 'Opening Paystack…' : `Pay ${formatNaira(total)}`}
    </button>
  );
}

function Notice({ title, body, wa }: { title: string; body: string; wa: string }) {
  return (
    <div className="space-y-4">
      <h1 className="text-[28px] leading-tight">{title}</h1>
      <p className="text-[15px] text-ink-2">{body}</p>
      <div className="flex flex-wrap gap-2">
        <Link href="/" className="flex h-12 flex-[1_1_150px] items-center justify-center rounded-xl bg-forest px-4 text-[15px] font-semibold whitespace-nowrap text-white">
          Back to the menu
        </Link>
        <a href={wa} className="flex h-12 flex-[1_1_150px] items-center justify-center rounded-xl border-[1.5px] border-forest px-4 text-[15px] font-semibold whitespace-nowrap text-forest">
          WhatsApp us
        </a>
      </div>
    </div>
  );
}

function ErrorView({ error, wa, onBack }: { error: CheckoutError; wa: string; onBack: () => void }) {
  const copy: Record<CheckoutError['error'], { title: string; body: string }> = {
    STORE_CLOSED: { title: "We've just closed", body: 'Ordering has stopped for today. Nothing was charged.' },
    ITEM_UNAVAILABLE: { title: 'Something just sold out', body: 'Go back to your cart to remove it, then pay. Nothing was charged.' },
    PRICE_CHANGED: { title: 'The price changed', body: 'Please review the new total.' },
    QUOTE_EXPIRED: { title: 'The delivery price expired', body: 'Get a fresh delivery price and try again.' },
    DELIVERY_UNAVAILABLE: { title: "Delivery isn't available right now", body: 'You can still order for pickup.' },
    LIMIT_EXCEEDED: { title: "That's a big order", body: "That's more than we can take online. Message us and we'll sort it out." },
    INVALID_INPUT: { title: 'Something needs fixing', body: 'Check your details and try again.' },
    RATE_LIMITED: { title: 'Too many tries', body: 'Please wait a minute and try again. Nothing was charged.' },
    PAYMENT_PROVIDER_DOWN: { title: "We couldn't reach Paystack", body: "Nothing was charged. Try again in a moment, or message us to order on WhatsApp." },
    ATTEMPT_STALE: { title: 'Please try again', body: 'That checkout had already finished. Nothing was charged for this attempt.' },
    PAYMENT_STARTING: { title: 'Still opening Paystack', body: 'Your order is saved. Try again in a few seconds; you will not be charged twice.' },
  };
  const c = copy[error.error];
  return (
    <div className="space-y-4">
      <h1 className="text-[28px] leading-tight">{c.title}</h1>
      <p className="text-[15px] text-ink-2">{c.body}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onBack} className="h-12 flex-[1_1_150px] rounded-xl bg-forest px-4 text-[15px] font-semibold whitespace-nowrap text-white">
          Try again
        </button>
        <a href={wa} className="flex h-12 flex-[1_1_150px] items-center justify-center rounded-xl border-[1.5px] border-forest px-4 text-[15px] font-semibold whitespace-nowrap text-forest">
          WhatsApp us
        </a>
      </div>
    </div>
  );
}
