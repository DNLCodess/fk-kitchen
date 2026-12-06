import type { DeliveryBand } from '@/server/catalog/types';
import { haversineKm, inServiceArea } from './distance';
import { FatalError, OutOfAreaError } from './errors';
import type { DeliveryProvider, DeliveryUpdate, Point, Quote } from './types';

const QUOTE_TTL_MS = 30 * 60_000;
// Bookings are deterministic ('manual:<order ref>'), so this record is only a convenience: if a
// server instance forgets it, re-booking produces the same booking.
const booked = new Map<string, { providerRef: string; bookedFeeKobo: number }>();

/**
 * The kitchen's own rider (spec §9.3 `manual`, FR-21): priced by the owner's distance bands, and
 * moved along by the owner's taps ("Rider left", "Delivered"). A fallback until a company is chosen.
 */
export class ManualDeliveryProvider implements DeliveryProvider {
  readonly id = 'manual';
  readonly capabilities = { scheduledPickup: false, webhooks: false, quoteLock: true };
  constructor(private readonly opts: { kitchen: Point; bands: DeliveryBand[]; radiusKm: number; prepBufferMin: number }) {}

  async getQuote(i: Parameters<DeliveryProvider['getQuote']>[0]): Promise<Quote> {
    if (this.opts.bands.length === 0) throw new FatalError('No delivery prices set');
    if (!inServiceArea(i.dropoff, this.opts.kitchen, this.opts.radiusKm)) throw new OutOfAreaError('Outside the delivery area');
    const km = haversineKm(this.opts.kitchen, i.dropoff);
    const band = [...this.opts.bands].sort((a, b) => a.upToKm - b.upToKm).find((b) => km <= b.upToKm);
    if (!band) throw new OutOfAreaError('Beyond the furthest delivery band');
    return { feeKobo: band.feeKobo, etaMin: this.opts.prepBufferMin + 10 + Math.ceil(km * 4), expiresAt: new Date(Date.now() + QUOTE_TTL_MS) };
  }

  async book(i: Parameters<DeliveryProvider['book']>[0]) {
    const b = { providerRef: `manual:${i.orderRef}`, bookedFeeKobo: i.quote.feeKobo };
    booked.set(i.orderRef, b);
    return b;
  }

  async findBooking(externalRef: string) {
    return booked.get(externalRef) ?? null;
  }

  async cancel(providerRef: string) {
    booked.delete(providerRef.replace(/^manual:/, ''));
    return { cancellationFeeKobo: 0 };
  }

  /** The owner's taps drive the order; the delivery itself just stays booked. */
  async getStatus(providerRef: string): Promise<DeliveryUpdate> {
    return { providerRef, status: 'booked', at: new Date(), raw: { manual: true } };
  }

  async parseWebhook(req: Request): Promise<never> {
    void req;
    throw new FatalError('manual has no webhooks');
  }
}
