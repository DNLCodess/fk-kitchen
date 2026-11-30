import 'server-only';
import { randomBytes } from 'node:crypto';
import { ORDER_TTL_MIN } from '@/config/payments';
import { serverEnv } from '@/lib/env';
import { computeTotals, type Totals } from '@/lib/paystack-fee';
import { normalizeNigerianPhone } from '@/lib/phone';
import { createAdminClient } from '@/lib/supabase/admin';
import { getMenuFresh, getStoreSettingsFresh } from '@/server/catalog/fresh';
import { priceCart, type PricedLine } from '@/server/checkout/price-cart';
import { getPaystackClient } from '@/server/payments/paystack';
import { PaystackRejectedError, PaystackUnavailableError, type PaystackClient } from '@/server/payments/paystack/types';
import { rateLimit } from '@/server/security/rate-limit';
import { newOrderRef, newTrackingToken } from '@/server/security/tokens';
import { getStoreState } from '@/server/store/hours';
import { CheckoutInput } from './schema';

export type Breakdown = Totals & { lines: PricedLine[] };

export type CheckoutError =
  | { ok: false; error: 'STORE_CLOSED'; nextOpenAt: string | null }
  | { ok: false; error: 'ITEM_UNAVAILABLE'; itemIds: string[] }
  | { ok: false; error: 'PRICE_CHANGED'; breakdown: Breakdown }
  | { ok: false; error: 'QUOTE_EXPIRED' }
  | { ok: false; error: 'DELIVERY_UNAVAILABLE' }
  | { ok: false; error: 'LIMIT_EXCEEDED'; limit: 'per_item' | 'per_order' }
  | { ok: false; error: 'INVALID_INPUT'; fields: string[] }
  | { ok: false; error: 'RATE_LIMITED'; retryAfterSec: number }
  | { ok: false; error: 'PAYMENT_PROVIDER_DOWN' }
  /** Another tap is still opening Paystack for this order: retry in a moment (same key). */
  | { ok: false; error: 'PAYMENT_STARTING' }
  /** The key belongs to an order that is paid or expired: start a new attempt with a new key. */
  | { ok: false; error: 'ATTEMPT_STALE' };

export type CheckoutSuccess = { ok: true; orderRef: string; trackingToken: string | null; authorizationUrl: string };
export type CheckoutResult = CheckoutSuccess | CheckoutError;
export type CheckoutCtx = { ip: string; now?: Date; paystack?: PaystackClient };

type Priced = { ok: true; breakdown: Breakdown; quote: { id: string; expiresAt: Date } | null } | CheckoutError;

/** A start older than this (well past Paystack's 10 s timeout) is treated as failed. */
const STALE_START_SEC = 20;
const REPLAY_WAIT_MS = 3000;

const REF_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const paymentReference = (orderRef: string) =>
  `${orderRef}-${Array.from(randomBytes(6), (b) => REF_ALPHABET[b % REF_ALPHABET.length]).join('')}`;

/** Price a cart exactly as Pay would, without creating anything. */
async function price(
  input: Pick<CheckoutInput, 'items' | 'fulfillment' | 'quoteId'>,
  now: Date,
): Promise<Priced> {
  const db = createAdminClient();
  const [settings, menu] = await Promise.all([getStoreSettingsFresh(), getMenuFresh()]);

  const state = getStoreState(now, settings);
  if (!state.isOpen) return { ok: false, error: 'STORE_CLOSED', nextOpenAt: state.nextOpenAt?.toISOString() ?? null };

  const priced = priceCart(
    input.items.map((i) => ({ itemId: i.id, quantity: i.qty })),
    menu,
    { maxQtyPerItem: settings.maxQtyPerItem, maxItemsPerOrder: settings.maxItemsPerOrder },
  );
  if (!priced.ok) {
    if (priced.error === 'ITEM_UNAVAILABLE') return { ok: false, error: 'ITEM_UNAVAILABLE', itemIds: priced.itemIds };
    if (priced.error === 'LIMIT_EXCEEDED') return { ok: false, error: 'LIMIT_EXCEEDED', limit: priced.limit };
    // Unknown ids mean the menu changed under the customer: same remedy as sold out.
    const known = new Set(menu.map((m) => m.id));
    return { ok: false, error: 'ITEM_UNAVAILABLE', itemIds: input.items.map((i) => i.id).filter((id) => !known.has(id)) };
  }

  let deliveryFeeKobo = 0;
  let quote: { id: string; expiresAt: Date } | null = null;
  if (input.fulfillment === 'pickup') {
    if (!settings.pickupEnabled) return { ok: false, error: 'INVALID_INPUT', fields: ['fulfillment'] };
  } else {
    if (!settings.deliveryEnabled || !input.quoteId) return { ok: false, error: 'DELIVERY_UNAVAILABLE' };
    const { data: q } = await db.from('delivery_quotes').select('id, fee_kobo, expires_at').eq('id', input.quoteId).maybeSingle();
    if (!q) return { ok: false, error: 'DELIVERY_UNAVAILABLE' };
    const expiresAt = new Date(q.expires_at);
    if (expiresAt <= now) return { ok: false, error: 'QUOTE_EXPIRED' };
    deliveryFeeKobo = Number(q.fee_kobo);
    quote = { id: q.id, expiresAt };
  }

  return { ok: true, breakdown: { ...computeTotals(priced.subtotalKobo, deliveryFeeKobo), lines: priced.lines }, quote };
}

/** Breakdown for the review step (spec FR-8). */
export async function previewCheckout(
  input: Pick<CheckoutInput, 'items' | 'fulfillment' | 'quoteId'>,
  now = new Date(),
): Promise<{ ok: true; breakdown: Breakdown } | CheckoutError> {
  const r = await price(input, now);
  return r.ok ? { ok: true, breakdown: r.breakdown } : r;
}

/**
 * Start Paystack for an order and store the session on its payment. The caller must own the start
 * (it created the order, or won claim_payment_start). On failure the claim is released so a retry
 * can take over immediately.
 */
async function startPayment(
  paystack: PaystackClient,
  order: { id: string; ref: string; email: string | null; totalKobo: number },
  payment: { id: string; reference: string },
  token: string,
): Promise<string | null> {
  const db = createAdminClient();
  try {
    const session = await paystack.initialize({
      reference: payment.reference,
      amountKobo: order.totalKobo,
      // Paystack requires an email; customers may skip it (receipt then goes nowhere).
      email: order.email ?? `orders+${order.ref.toLowerCase()}@fkkitchen.ng`,
      callbackUrl: `${serverEnv().siteUrl}/track/${token}`,
      metadata: { order_ref: order.ref },
    });
    const { error } = await db
      .from('payments')
      .update({ authorization_url: session.authorizationUrl, access_code: session.accessCode })
      .eq('id', payment.id);
    if (error) throw new Error(`Could not save the Paystack session: ${error.message}`);
    return session.authorizationUrl;
  } catch (e) {
    if (e instanceof PaystackUnavailableError || e instanceof PaystackRejectedError) {
      await db.from('payments').update({ init_started_at: null }).eq('id', payment.id);
      return null;
    }
    throw e;
  }
}

const fieldsOf = (issues: { path: PropertyKey[] }[]) => [...new Set(issues.map((i) => i.path.join('.')))];

/** Validate everything on the server, create the order once, and hand back Paystack's URL (spec §10.1). */
export async function checkout(raw: unknown, ctx: CheckoutCtx): Promise<CheckoutResult> {
  const now = ctx.now ?? new Date();
  const paystack = ctx.paystack ?? getPaystackClient();
  const db = createAdminClient();

  const ipLimit = await rateLimit(`checkout:ip:${ctx.ip}`, 10, 60);
  if (!ipLimit.ok) return { ok: false, error: 'RATE_LIMITED', retryAfterSec: ipLimit.retryAfterSec };

  const parsed = CheckoutInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: 'INVALID_INPUT', fields: fieldsOf(parsed.error.issues) };
  const input = parsed.data;
  const phone = normalizeNigerianPhone(input.customer.phone);
  if (!phone) return { ok: false, error: 'INVALID_INPUT', fields: ['customer.phone'] };

  // A repeat of a Pay that already created an order returns that order (E4), whatever changed since.
  const { data: existing } = await db
    .from('orders')
    .select(EXISTING_COLUMNS)
    .eq('idempotency_key', input.idempotencyKey)
    .maybeSingle();
  if (existing) return replay(paystack, existing, now);

  const phoneLimit = await rateLimit(`checkout:phone:${phone}`, 5, 60);
  if (!phoneLimit.ok) return { ok: false, error: 'RATE_LIMITED', retryAfterSec: phoneLimit.retryAfterSec };

  const priced = await price(input, now);
  if (!priced.ok) return priced;
  const { breakdown, quote } = priced;
  if (input.expectedTotalKobo !== breakdown.totalKobo) return { ok: false, error: 'PRICE_CHANGED', breakdown };

  const { token, hash } = newTrackingToken();
  const ttl = new Date(now.getTime() + ORDER_TTL_MIN * 60_000);
  const expiresAt = quote && quote.expiresAt < ttl ? quote.expiresAt : ttl;

  for (let attempt = 0; attempt < 5; attempt++) {
    const ref = newOrderRef();
    const { data, error } = await db
      .rpc('create_order', {
        p_order: {
          public_ref: ref,
          tracking_token_hash: hash,
          idempotency_key: input.idempotencyKey,
          customer_name: input.customer.name,
          customer_phone: phone,
          customer_email: input.customer.email ?? null,
          fulfillment: input.fulfillment,
          delivery_notes: input.deliveryNotes ?? null,
          quote_id: quote?.id ?? null,
          subtotal_kobo: breakdown.subtotalKobo,
          delivery_fee_kobo: breakdown.deliveryFeeKobo,
          processing_fee_kobo: breakdown.processingFeeKobo,
          total_kobo: breakdown.totalKobo,
          expires_at: expiresAt.toISOString(),
          env: serverEnv().appEnv,
        },
        p_items: breakdown.lines.map((l) => ({
          menu_item_id: l.itemId,
          name_snapshot: l.name,
          unit_price_kobo: l.unitPriceKobo,
          quantity: l.quantity,
          line_total_kobo: l.lineTotalKobo,
        })),
        p_payment: { reference: paymentReference(ref), amount_kobo: breakdown.totalKobo },
      })
      .single();

    if (error) {
      if (error.code === '23505' && /public_ref|payments_reference/.test(error.message)) continue; // ref collision: retry
      if (error.code === '23505' && /quote/.test(error.message)) return { ok: false, error: 'QUOTE_EXPIRED' };
      throw new Error(`Could not create the order: ${error.message}`);
    }
    if (!data.created) {
      const { data: winner } = await db
        .from('orders')
        .select(EXISTING_COLUMNS)
        .eq('id', data.order_id)
        .single();
      return replay(paystack, winner!, now);
    }

    const { data: pay } = await db.from('payments').select('id, reference').eq('order_id', data.order_id).eq('kind', 'order').single();
    const url = await startPayment(
      paystack,
      { id: data.order_id, ref: data.public_ref, email: input.customer.email ?? null, totalKobo: breakdown.totalKobo },
      pay!,
      token,
    );
    if (!url) return { ok: false, error: 'PAYMENT_PROVIDER_DOWN' };
    return { ok: true, orderRef: data.public_ref, trackingToken: token, authorizationUrl: url };
  }
  throw new Error('Could not allocate a unique order reference');
}

const EXISTING_COLUMNS = 'id, public_ref, status, expires_at, customer_email, total_kobo, payments(id, reference, authorization_url, kind)';

type ExistingOrder = {
  id: string;
  public_ref: string;
  status: string;
  expires_at: string;
  customer_email: string | null;
  total_kobo: number;
  payments: { id: string; reference: string; authorization_url: string | null; kind: string }[];
};

/**
 * Return an order created by an earlier tap (review C1). Never replaces a link while another tap
 * is opening Paystack: wait briefly for its URL, else ask the client to retry. Only a failed or
 * stale start is taken over, with a new tracking token and a new Paystack reference (Paystack
 * rejects a reused one).
 */
async function replay(paystack: PaystackClient, o: ExistingOrder, now: Date): Promise<CheckoutResult> {
  // Only a still-payable order is replayed (review I1); anything else needs a fresh attempt.
  if (o.status !== 'pending_payment' || new Date(o.expires_at) <= now) return { ok: false, error: 'ATTEMPT_STALE' };
  const db = createAdminClient();
  const pay = o.payments.find((p) => p.kind === 'order');
  if (!pay) throw new Error(`Order ${o.public_ref} has no payment`);
  if (pay.authorization_url) return { ok: true, orderRef: o.public_ref, trackingToken: null, authorizationUrl: pay.authorization_url };

  for (let waited = 0; waited < REPLAY_WAIT_MS; waited += 300) {
    await new Promise((r) => setTimeout(r, 300));
    const { data } = await db.from('payments').select('authorization_url').eq('id', pay.id).single();
    if (data?.authorization_url) return { ok: true, orderRef: o.public_ref, trackingToken: null, authorizationUrl: data.authorization_url };
  }

  const { data: claimed } = await db.rpc('claim_payment_start', { p_payment_id: pay.id, p_stale_sec: STALE_START_SEC });
  if (!claimed) return { ok: false, error: 'PAYMENT_STARTING' };

  const { token, hash } = newTrackingToken();
  const reference = paymentReference(o.public_ref);
  await db.from('orders').update({ tracking_token_hash: hash }).eq('id', o.id);
  await db.from('payments').update({ reference }).eq('id', pay.id);
  const url = await startPayment(paystack, { id: o.id, ref: o.public_ref, email: o.customer_email, totalKobo: Number(o.total_kobo) }, { id: pay.id, reference }, token);
  if (!url) return { ok: false, error: 'PAYMENT_PROVIDER_DOWN' };
  return { ok: true, orderRef: o.public_ref, trackingToken: token, authorizationUrl: url };
}
