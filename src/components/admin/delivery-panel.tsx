'use client';

import { formatPhoneForDisplay } from '@/lib/phone';
import type { BoardOrder, OrderDetail } from '@/server/admin/orders';

const STATUS: Record<NonNullable<BoardOrder['delivery']>['status'], string> = {
  requested: 'Booking a rider…',
  booked: 'Rider booked',
  rider_assigned: 'Rider coming to the kitchen',
  picked_up: 'Rider has the food',
  delivered: 'Delivered',
  failed: 'Drop-off failed',
  cancelled: 'Rider cancelled',
};
const btn = 'flex h-14 w-full items-center justify-center rounded-2xl px-4 text-[17px] font-semibold whitespace-nowrap disabled:opacity-60';

/**
 * Delivery on the owner's order page (FR-25, FR-20): where it's going, who's carrying it, and the
 * one or two things to do when delivery goes wrong (§13 E22–E30).
 */
export function AdminDeliveryPanel({
  delivery,
  dropoff,
  trackingUrl,
  attention,
  busy,
  onRetry,
  onPickup,
  onSendLink,
  onRedeliver,
}: {
  delivery: BoardOrder['delivery'];
  dropoff: OrderDetail['dropoff'];
  trackingUrl: string | null;
  attention: string | null;
  busy: boolean;
  onRetry: (mode: 'provider' | 'manual') => void;
  onPickup: () => void;
  onSendLink: () => void;
  onRedeliver: () => void;
}) {
  const bookingTrouble = attention === 'delivery_booking_failed' || attention === 'rider_cancelled' || attention === 'delivery_stale';
  return (
    <section aria-label="Delivery" className="space-y-3 rounded-2xl border-[1.5px] border-line p-4 text-[17px]">
      <h2 className="text-[20px]">Delivery</h2>
      <p className="font-semibold">
        {delivery ? STATUS[delivery.status] : 'No rider booked yet'}
        {delivery?.provider === 'manual' ? ' · your own rider' : ''}
      </p>
      {delivery?.riderName && delivery.riderPhone && (
        <p>
          {delivery.riderName} · {formatPhoneForDisplay(delivery.riderPhone)}{' '}
          <a href={`tel:${delivery.riderPhone}`} className="font-semibold text-forest underline">
            Call rider {delivery.riderName}
          </a>
        </p>
      )}
      {dropoff && (
        <div>
          {dropoff.lat !== null && dropoff.lng !== null ? (
            <a
              href={`https://www.openstreetmap.org/?mlat=${dropoff.lat}&mlon=${dropoff.lng}#map=17/${dropoff.lat}/${dropoff.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-forest underline"
            >
              {dropoff.address} (map)
            </a>
          ) : (
            <p>{dropoff.address}</p>
          )}
          {dropoff.notes && <p className="text-[var(--owner-ink-2)]">{dropoff.notes}</p>}
        </div>
      )}
      {trackingUrl && (
        <a href={trackingUrl} target="_blank" rel="noopener noreferrer" className="block font-semibold text-forest underline">
          Rider tracking page
        </a>
      )}
      {bookingTrouble && (
        <div className="flex flex-col gap-2">
          <button type="button" disabled={busy} onClick={() => onRetry('provider')} className={`${btn} bg-forest text-white`}>
            Retry booking
          </button>
          <button type="button" disabled={busy} onClick={() => onRetry('manual')} className={`${btn} border-[1.5px] border-forest text-forest`}>
            Use my own rider
          </button>
          <button type="button" disabled={busy} onClick={onPickup} className={`${btn} border-[1.5px] border-line text-ink`}>
            Switch to pickup
          </button>
        </div>
      )}
      {attention === 'delivery_price_changed' && (
        <div className="flex flex-col gap-2">
          <button type="button" disabled={busy} onClick={onSendLink} className={`${btn} bg-forest text-white`}>
            Send link on WhatsApp
          </button>
          {/* If the customer answers by phone instead (§11.4: call after 20 minutes). */}
          <button type="button" disabled={busy} onClick={onPickup} className={`${btn} border-[1.5px] border-line text-ink`}>
            Switch to pickup
          </button>
          <button type="button" disabled={busy} onClick={() => onRetry('manual')} className={`${btn} border-[1.5px] border-forest text-forest`}>
            Use my own rider
          </button>
        </div>
      )}
      {attention === 'delivery_failed' && (
        <div className="flex flex-col gap-2">
          <button type="button" disabled={busy} onClick={onRedeliver} className={`${btn} bg-forest text-white`}>
            Re-deliver
          </button>
          <p className="text-[16px] text-[var(--owner-ink-2)]">Call the customer first. Re-delivering asks them to pay the new delivery fee; or cancel the order below.</p>
        </div>
      )}
    </section>
  );
}
