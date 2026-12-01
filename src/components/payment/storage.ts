/**
 * The order a customer is paying for, kept on the device so the site can help them if the
 * browser tab is killed while they pay in a bank app (spec FR-14a, E44). localStorage plus a
 * first-party cookie, because some browsers (Opera Mini, private mode) lose one or the other.
 */
export type PendingPayment = { ref: string; token: string; authorizationUrl: string; at: number };

const KEY = 'fk-pending-payment';
const MAX_AGE_MS = 2 * 60 * 60 * 1000;

function parse(raw: string | null | undefined): PendingPayment | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<PendingPayment>;
    if (typeof v.ref !== 'string' || typeof v.token !== 'string' || typeof v.at !== 'number') return null;
    if (Date.now() - v.at > MAX_AGE_MS) return null;
    return { ref: v.ref, token: v.token, authorizationUrl: String(v.authorizationUrl ?? ''), at: v.at };
  } catch {
    return null;
  }
}

function readCookie(): string | null {
  try {
    const hit = document.cookie.split('; ').find((c) => c.startsWith(`${KEY}=`));
    return hit ? decodeURIComponent(hit.slice(KEY.length + 1)) : null;
  } catch {
    return null;
  }
}

export function savePending(p: PendingPayment): void {
  const value = JSON.stringify(p);
  try {
    localStorage.setItem(KEY, value);
  } catch {}
  try {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${KEY}=${encodeURIComponent(value)}; max-age=${MAX_AGE_MS / 1000}; path=/; SameSite=Lax${secure}`;
  } catch {}
}

export function readPending(): PendingPayment | null {
  let fromStorage: string | null = null;
  try {
    fromStorage = localStorage.getItem(KEY);
  } catch {}
  return parse(fromStorage) ?? parse(readCookie());
}

export function clearPending(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {}
  try {
    document.cookie = `${KEY}=; max-age=0; path=/; SameSite=Lax`;
  } catch {}
}

/** The checkout's saved attempt key (sessionStorage). Forget it once its order is settled. */
export const CHECKOUT_ATTEMPT_KEY = 'fk-checkout-attempt';
export function clearCheckoutAttempt(): void {
  try {
    sessionStorage.removeItem(CHECKOUT_ATTEMPT_KEY);
  } catch {}
}
