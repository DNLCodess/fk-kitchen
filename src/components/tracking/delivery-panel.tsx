'use client';

import { useState } from 'react';
import { formatNaira } from '@/lib/money';
import type { TrackingView } from '@/server/tracking/view-model';

const STATUS_COPY: Record<NonNullable<TrackingView['delivery']>['status'], string> = {
  requested: 'Booking your rider',
  booked: 'Rider booked',
  rider_assigned: 'A rider is on the way to the kitchen',
  picked_up: 'Your rider has your food and is on the way',
  delivered: 'Delivered',
  failed: "The rider couldn't complete the delivery. We'll call you.",
  cancelled: 'Finding you another rider',
};

/**
 * The rider's progress, and the customer's choice after a delivery price change (spec §11.4):
 * pay the difference, switch to pickup, or cancel. The kitchen never pays the difference.
 */
export function DeliveryPanel({
  delivery,
  actionRequired,
  onTopUp,
  onChoice,
  busy,
}: {
  delivery: TrackingView['delivery'];
  actionRequired: TrackingView['actionRequired'];
  onTopUp: () => void;
  onChoice: (choice: 'pickup' | 'refund') => void;
  busy: boolean;
}) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  if (actionRequired) {
    const a = actionRequired;
    const again = a.kind === 'redelivery';
    return (
      <section aria-label={again ? 'Delivery again' : 'Delivery price changed'} className="space-y-3 rounded-2xl border-[1.5px] border-[#E9C98A] bg-[var(--warn-tint)] p-4">
        <h2 className="text-[19px] leading-snug">
          {again
            ? `Your delivery didn't reach you. A new delivery costs ${formatNaira(a.toKobo - a.fromKobo)}.`
            : `Delivery price changed from ${formatNaira(a.fromKobo)} to ${formatNaira(a.toKobo)}.`}
        </h2>
        <p className="text-[15px]">
          {again ? 'Choose how you\'d like to get your food:' : "The delivery company raised its price. We're still preparing your food. Choose how you'd like to continue:"}
        </p>
        <div className="flex flex-col gap-2">
          <button type="button" disabled={busy} onClick={onTopUp} className="h-12 w-full rounded-xl bg-forest px-4 text-[15px] font-semibold whitespace-nowrap text-white disabled:opacity-70">
            Pay {formatNaira(a.topUpKobo)}
          </button>
          {a.pickupAllowed && (
            <button type="button" disabled={busy} onClick={() => onChoice('pickup')} className="h-12 w-full rounded-xl border-[1.5px] border-forest bg-white px-4 text-[15px] font-semibold whitespace-nowrap text-forest disabled:opacity-70">
              Switch to pickup
            </button>
          )}
          {confirmCancel ? (
            <button type="button" disabled={busy} onClick={() => onChoice('refund')} className="h-12 w-full rounded-xl border-[1.5px] border-[var(--danger)] bg-white px-4 text-[15px] font-semibold whitespace-nowrap text-[var(--danger)] disabled:opacity-70">
              Yes, cancel and refund {formatNaira(a.refundKobo)}
            </button>
          ) : (
            <button type="button" disabled={busy} onClick={() => setConfirmCancel(true)} className="h-12 w-full rounded-xl px-4 text-[15px] font-semibold whitespace-nowrap text-ink-2 disabled:opacity-70">
              Cancel and refund
            </button>
          )}
        </div>
        <p className="text-[13.5px] text-ink-2">
          {a.pickupAllowed ? (again ? 'Pickup: collect your order from the kitchen. ' : 'Pickup refunds your delivery fee. ') : ''}Cancelling refunds your total minus Paystack&apos;s
          processing fee, which Paystack keeps.
        </p>
      </section>
    );
  }
  if (!delivery) return null;
  return (
    <section aria-label="Delivery" className="space-y-2 rounded-2xl border border-line p-4">
      <p role="status" className="text-[16px] font-semibold">
        {STATUS_COPY[delivery.status]}
      </p>
      {delivery.rider && (
        <p className="text-[15px]">
          Your rider is {delivery.rider.name}.{' '}
          <a href={`tel:${delivery.rider.phone}`} className="font-semibold text-forest underline">
            Call {delivery.rider.name}
          </a>
        </p>
      )}
      {delivery.trackingUrl && (
        <a href={delivery.trackingUrl} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center rounded-xl border-[1.5px] border-forest px-4 text-[15px] font-semibold whitespace-nowrap text-forest">
          Track the rider
        </a>
      )}
    </section>
  );
}
