/** Delivery provider contract (spec §9.3). Every adapter implements this; the app never calls a provider directly. */
export type Point = { lat: number; lng: number };
export type Contact = { name: string; phone: string };
export type Parcel = { name: string; qty: number };
export type Quote = { providerQuoteId?: string; feeKobo: number; etaMin: number; expiresAt: Date };

export const NORMALIZED_STATUSES = ['requested', 'booked', 'rider_assigned', 'picked_up', 'delivered', 'failed', 'cancelled'] as const;
export type NormalizedStatus = (typeof NORMALIZED_STATUSES)[number];

/** Spec §8.3: an update whose rank is not higher than the current one is ignored (out-of-order webhooks). */
export const STATUS_RANK: Record<NormalizedStatus, number> = {
  requested: 0,
  booked: 1,
  rider_assigned: 2,
  picked_up: 3,
  delivered: 4,
  failed: 4,
  cancelled: 4,
};

export type DeliveryUpdate = { providerRef: string; status: NormalizedStatus; rider?: Contact; eta?: Date; at: Date; raw: unknown };

export interface DeliveryProvider {
  id: string;
  capabilities: { scheduledPickup: boolean; webhooks: boolean; quoteLock: boolean };
  getQuote(i: { pickup: Point; dropoff: Point & { address: string }; items: Parcel[] }): Promise<Quote>;
  book(i: { quote: Quote; orderRef: string; pickupAt?: Date; sender: Contact; recipient: Contact; notes?: string }): Promise<{
    providerRef: string;
    bookedFeeKobo: number;
    trackingUrl?: string;
  }>;
  /** Spec §12: before retrying a booking that timed out, look it up by our order ref. */
  findBooking(externalRef: string): Promise<{ providerRef: string; bookedFeeKobo: number } | null>;
  cancel(providerRef: string): Promise<{ cancellationFeeKobo: number }>;
  getStatus(providerRef: string): Promise<DeliveryUpdate>;
  /** Throws if the request isn't verifiably from the provider. */
  parseWebhook(req: Request): Promise<{ eventKey: string; updates: DeliveryUpdate[] }>;
}
