/** Typed adapter errors (spec §9.3). Callers decide retries and owner flags from the type alone. */
export class DeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
/** Temporary: network, timeout, 5xx. Safe to retry (after checking for an existing booking). */
export class RetryableError extends DeliveryError {}
/** The provider's price is now higher than the quote. Never retried: the customer decides (§11.4). */
export class PriceChangedError extends DeliveryError {
  constructor(public readonly newFeeKobo: number) {
    super(`Delivery price changed to ${newFeeKobo} kobo`);
  }
}
export class OutOfAreaError extends DeliveryError {}
/** No rider available right now. */
export class NoCapacityError extends DeliveryError {}
/** Will not succeed by retrying (bad request, wallet empty, account problem). `reason` is shown to the owner. */
export class FatalError extends DeliveryError {
  constructor(public readonly reason: string) {
    super(reason);
  }
}

/** Reject with RetryableError if `p` takes longer than `ms` (spec §12 timeouts). */
export async function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new RetryableError(`${what} timed out after ${ms / 1000}s`)), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Spec §12: delivery provider 8 s for quotes, 15 s for bookings. */
export const QUOTE_TIMEOUT_MS = 8000;
export const BOOK_TIMEOUT_MS = 15000;
