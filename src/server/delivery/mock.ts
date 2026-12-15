import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { inServiceArea, haversineKm } from './distance';
import { FatalError, OutOfAreaError, PriceChangedError, RetryableError } from './errors';
import { NORMALIZED_STATUSES, type Contact, type DeliveryProvider, type DeliveryUpdate, type NormalizedStatus, type Point, type Quote } from './types';

type Ride = { providerRef: string; externalRef: string; feeKobo: number; status: NormalizedStatus; rider?: Contact; cancels: number; at: Date };
type Script = { getQuote?: Error; book?: Error | { feeKobo: number } | 'timeout'; cancelFeeKobo?: number };

// Shared by every instance in this process, so the job runner, webhooks and the dev page see the
// same rides (local and preview only; env.ts refuses the mock in production).
// Kept on globalThis: Next can load route handlers and server actions as separate module copies
// in one process, and they must all see the same rides and secret.
const shared = ((globalThis as { __fkMockDelivery?: { rides: Map<string, Ride>; pending: Script; secret: string } }).__fkMockDelivery ??= {
  rides: new Map<string, Ride>(),
  pending: {},
  secret: randomBytes(32).toString('hex'),
});
const rides = shared.rides;
const SECRET = shared.secret;
const QUOTE_TTL_MS = 30 * 60_000;

/** A scriptable stand-in delivery company for development and tests (spec §9.3 `mock`). */
export class MockDeliveryProvider implements DeliveryProvider {
  readonly id: string;
  readonly capabilities = { scheduledPickup: true, webhooks: true, quoteLock: true };
  constructor(private readonly opts: { kitchen: Point; radiusKm: number; id?: string }) {
    this.id = opts.id ?? 'mock';
  }

  /** Queue a failure or override for the next call of each kind. */
  script(next: Script) {
    Object.assign(shared.pending, next);
  }

  static reset() {
    rides.clear();
    shared.pending = {};
  }
  static rides(): Ride[] {
    return [...rides.values()];
  }
  /** Move a ride on (dev page and tests). */
  static setStatus(providerRef: string, status: NormalizedStatus, rider?: Contact) {
    const r = [...rides.values()].find((x) => x.providerRef === providerRef);
    if (r) Object.assign(r, { status, rider: rider ?? r.rider, at: new Date() });
  }

  async getQuote(i: Parameters<DeliveryProvider['getQuote']>[0]): Promise<Quote> {
    const scripted = take('getQuote');
    if (scripted) throw scripted;
    if (!inServiceArea(i.dropoff, this.opts.kitchen, this.opts.radiusKm)) throw new OutOfAreaError('Outside the delivery area');
    const km = Math.max(1, Math.ceil(haversineKm(i.pickup, i.dropoff)));
    return { providerQuoteId: `mq_${randomBytes(6).toString('hex')}`, feeKobo: 50000 + 15000 * km, etaMin: 20 + Math.ceil(km * 4), expiresAt: new Date(Date.now() + QUOTE_TTL_MS) };
  }

  async book(i: Parameters<DeliveryProvider['book']>[0]) {
    const existing = rides.get(i.orderRef);
    if (existing && existing.status !== 'cancelled') return { providerRef: existing.providerRef, bookedFeeKobo: existing.feeKobo, trackingUrl: trackingUrl(existing.providerRef) };
    const scripted = take('book');
    if (scripted instanceof Error) throw scripted;
    if (scripted && scripted !== 'timeout' && scripted.feeKobo > i.quote.feeKobo) throw new PriceChangedError(scripted.feeKobo);
    const feeKobo = scripted && scripted !== 'timeout' ? scripted.feeKobo : i.quote.feeKobo;
    const ride: Ride = { providerRef: `mock_${randomBytes(6).toString('hex')}`, externalRef: i.orderRef, feeKobo, status: 'booked', cancels: 0, at: new Date() };
    rides.set(i.orderRef, ride);
    // A timeout after the provider accepted: the booking exists but our caller never heard back.
    if (scripted === 'timeout') throw new RetryableError('mock booking timed out');
    return { providerRef: ride.providerRef, bookedFeeKobo: feeKobo, trackingUrl: trackingUrl(ride.providerRef) };
  }

  async findBooking(externalRef: string) {
    const r = rides.get(externalRef);
    return r && r.status !== 'cancelled' && r.status !== 'failed' ? { providerRef: r.providerRef, bookedFeeKobo: r.feeKobo } : null;
  }

  async cancel(providerRef: string) {
    const r = byRef(providerRef);
    r.status = 'cancelled';
    r.cancels += 1;
    const fee = shared.pending.cancelFeeKobo ?? 0;
    delete shared.pending.cancelFeeKobo;
    return { cancellationFeeKobo: fee };
  }

  async getStatus(providerRef: string): Promise<DeliveryUpdate> {
    const r = byRef(providerRef);
    return { providerRef, status: r.status, rider: r.rider, at: r.at, raw: { mock: true } };
  }

  sign(body: string): string {
    return createHmac('sha256', SECRET).update(body).digest('hex');
  }

  async parseWebhook(req: Request) {
    const body = await req.text();
    const given = Buffer.from(req.headers.get('x-mock-signature') ?? '');
    const want = Buffer.from(this.sign(body));
    if (given.length !== want.length || !timingSafeEqual(given, want)) throw new FatalError('Bad mock webhook signature');
    const e = JSON.parse(body) as { eventId: string; providerRef: string; status: string; rider?: Contact; at: string };
    if (!NORMALIZED_STATUSES.includes(e.status as NormalizedStatus)) throw new FatalError(`Unknown status ${e.status}`);
    return { eventKey: e.eventId, updates: [{ providerRef: e.providerRef, status: e.status as NormalizedStatus, rider: e.rider, at: new Date(e.at), raw: e }] };
  }
}

function take<K extends 'getQuote' | 'book'>(k: K): Script[K] {
  const v = shared.pending[k];
  delete shared.pending[k];
  return v;
}
function byRef(providerRef: string): Ride {
  const r = [...rides.values()].find((x) => x.providerRef === providerRef);
  if (!r) throw new FatalError(`No mock ride ${providerRef}`);
  return r;
}
const trackingUrl = (ref: string) => `https://mock-delivery.example/track/${ref}`;
