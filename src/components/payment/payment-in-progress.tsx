'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { checkPaymentAction, pendingStatusAction } from '@/app/(public)/track/actions';
import { useCartMaybe } from '@/components/cart/cart-provider';
import type { TrackingView } from '@/server/tracking/view-model';
import { clearCheckoutAttempt, clearPending, readPending, type PendingPayment } from './storage';

type Status = (token: string) => Promise<TrackingView | null>;
type Shown = { kind: 'paying'; pending: PendingPayment; view: TrackingView } | { kind: 'paid'; pending: PendingPayment } | null;

/**
 * "Payment in progress for order FK-XXXX" on return to the site (spec FR-14a, E44): check the
 * payment or resume it, so the customer never pays twice.
 */
export function PaymentInProgressBanner({ status = pendingStatusAction, check = checkPaymentAction }: { status?: Status; check?: Status }) {
  const [shown, setShown] = useState<Shown>(null);
  const [checking, setChecking] = useState(false);
  const cart = useCartMaybe();
  const clearCart = cart?.clear;
  // Checkout and tracking pages show the payment state themselves.
  const pathname = usePathname();
  const hidden = pathname.startsWith('/checkout') || pathname.startsWith('/track');

  const apply = (pending: PendingPayment, view: TrackingView | null) => {
    if (!view || view.paymentState === 'expired' || view.paymentState === 'failed') {
      clearPending();
      clearCheckoutAttempt();
      setShown(null);
    } else if (view.paymentState === 'paid') {
      clearPending();
      clearCheckoutAttempt();
      clearCart?.();
      setShown({ kind: 'paid', pending });
    } else {
      setShown({ kind: 'paying', pending, view });
    }
  };

  useEffect(() => {
    if (hidden) return;
    const pending = readPending();
    if (!pending) return;
    let live = true;
    status(pending.token).then((view) => live && apply(pending, view));
    return () => {
      live = false;
    };
    // The banner lives in the shared layout, so re-check on each page the customer visits.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- status/apply are stable for this purpose
  }, [pathname, hidden]);

  if (!shown || hidden) return null;
  const box = 'fixed inset-x-3.5 top-4 z-50 mx-auto max-w-xl rounded-2xl border border-line bg-white p-4 text-[14.5px] shadow-lg';
  const btn = 'flex h-11 flex-[1_1_140px] items-center justify-center rounded-xl px-4 font-semibold whitespace-nowrap';

  if (shown.kind === 'paid') {
    return (
      <div role="status" className={box}>
        <p className="font-semibold">Order {shown.pending.ref} is paid.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href={`/track/${shown.pending.token}`} className={`${btn} bg-forest text-white`}>
            Track it
          </Link>
          <button type="button" onClick={() => setShown(null)} className={`${btn} border-[1.5px] border-line`}>
            Close
          </button>
        </div>
      </div>
    );
  }

  const { pending, view } = shown;
  return (
    <div role="status" className={box}>
      <p className="font-semibold">Payment in progress for order {pending.ref}</p>
      <p className="mt-1 text-ink-2">
        {view.paymentState === 'pending_bank'
          ? 'Your bank is still confirming. No need to pay again.'
          : "If you've already paid, check before paying again."}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={checking}
          onClick={async () => {
            setChecking(true);
            apply(pending, await check(pending.token));
            setChecking(false);
          }}
          className={`${btn} bg-forest text-white disabled:opacity-70`}
        >
          Check payment
        </button>
        {view.authorizationUrl && (
          <a href={view.authorizationUrl} className={`${btn} border-[1.5px] border-forest text-forest`}>
            Resume payment
          </a>
        )}
        {/* Hides the banner for now; the payment is still remembered for the next page. */}
        <button type="button" onClick={() => setShown(null)} className={`${btn} flex-[0_1_90px] border-[1.5px] border-line text-ink`}>
          Hide
        </button>
      </div>
    </div>
  );
}
