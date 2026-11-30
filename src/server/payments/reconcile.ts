import 'server-only';
import { PENDING_GRACE_MIN } from '@/config/payments';
import { ConflictError } from '@/lib/errors';
import { serverEnv } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import { transitionOrder } from '@/server/orders/transition';
import { PaystackUnavailableError } from './paystack/types';
import { isVerifyDue } from './reconcile-schedule';
import { verifyOrderPayment } from './verify-order';

const MIN = 60_000;
const BATCH = 50;
/** Hard cap per run (40 pages × 50). Checkout rate limits keep the real window far smaller. */
const MAX_PAGES = 40;

type Cursor = { createdAt: string; id: string } | null;
/** Keyset paging on (created_at, id): rows that change status mid-scan can't shift later pages. */
const after = (c: Cursor) => (c ? `created_at.gt.${c.createdAt},and(created_at.eq.${c.createdAt},id.gt.${c.id})` : null);

/**
 * Third path to 'paid' (spec §10.2): ask Paystack about recent unpaid orders on a schedule, so an
 * order is confirmed even if the webhook never arrives and the customer never comes back.
 */
export async function reconcilePayments(now = new Date(), opts: { batch?: number } = {}): Promise<{ checked: number; paid: number }> {
  const db = createAdminClient();
  const since = new Date(now.getTime() - (PENDING_GRACE_MIN + 5) * MIN).toISOString();
  const batch = opts.batch ?? BATCH;
  let checked = 0;
  let paid = 0;
  let cursor: Cursor = null;

  pages: for (let page = 0; page < MAX_PAGES; page++) {
    let q = db
      .from('orders')
      .select('id, created_at, expires_at, payments(kind, status, verify_count, last_verified_at)')
      .in('status', ['pending_payment', 'expired'])
      .eq('env', serverEnv().appEnv) // never another environment's orders (shared database)
      .gte('created_at', since);
    const filter = after(cursor);
    if (filter) q = q.or(filter);
    const { data: orders, error } = await q.order('created_at').order('id').limit(batch);
    if (error) throw new Error(`reconcile: ${error.message}`);
    if (!orders?.length) break;

    for (const o of orders) {
      const p = o.payments.find((x) => x.kind === 'order');
      if (!p || p.status === 'success') continue;
      const due = isVerifyDue(
        { createdAt: new Date(o.created_at), expiresAt: new Date(o.expires_at) },
        { status: p.status, verifyCount: p.verify_count, lastVerifiedAt: p.last_verified_at ? new Date(p.last_verified_at) : null },
        now,
      );
      if (!due) continue;
      checked += 1;
      try {
        const outcome = await verifyOrderPayment(o.id, 'reconcile');
        if (outcome === 'paid' || outcome === 'late_paid') paid += 1;
      } catch (e) {
        if (e instanceof PaystackUnavailableError) break pages; // Paystack is down: try again next tick
        console.error('[reconcile] order', o.id, e instanceof Error ? e.message : e);
      }
    }
    const last = orders[orders.length - 1];
    cursor = { createdAt: last.created_at, id: last.id };
    if (orders.length < batch) break;
  }
  return { checked, paid };
}

/**
 * Expire unpaid orders (spec FR-14): after expires_at, unless Paystack says the payment is still
 * in progress, in which case wait until the 90-minute grace runs out.
 */
export async function expireOrders(now = new Date(), opts: { batch?: number } = {}): Promise<number> {
  const db = createAdminClient();
  const batch = opts.batch ?? BATCH;
  let expired = 0;
  let cursor: Cursor = null;

  for (let page = 0; page < MAX_PAGES; page++) {
    let q = db
      .from('orders')
      .select('id, version, fulfillment, created_at, expires_at, payments(kind, status, last_verified_at)')
      .eq('status', 'pending_payment')
      .eq('env', serverEnv().appEnv)
      .lte('expires_at', now.toISOString());
    const filter = after(cursor);
    if (filter) q = q.or(filter);
    const { data: orders, error } = await q.order('created_at').order('id').limit(batch);
    if (error) throw new Error(`expire: ${error.message}`);
    if (!orders?.length) break;

    for (const o of orders) {
      const pay = o.payments.find((p) => p.kind === 'order');
      const pending = pay?.status === 'pending';
      const graceOver = now.getTime() - new Date(o.created_at).getTime() >= PENDING_GRACE_MIN * MIN;
      // Expire only on Paystack's word after expiry (review I2): if it hasn't answered since
      // expires_at (outage, or the check hasn't run yet), wait — unless the grace has run out.
      const answeredSinceExpiry = !!pay?.last_verified_at && new Date(pay.last_verified_at) >= new Date(o.expires_at);
      if (!graceOver && (pending || !answeredSinceExpiry)) continue;
      try {
        await transitionOrder(db, {
          orderId: o.id,
          from: 'pending_payment',
          to: 'expired',
          expectedVersion: o.version,
          actor: 'system:expire',
          fulfillment: o.fulfillment,
          reason: pending ? 'payment still pending after grace period' : 'not paid in time',
        });
        expired += 1;
      } catch (e) {
        if (!(e instanceof ConflictError)) throw e; // paid in the meantime: fine
      }
    }
    const last = orders[orders.length - 1];
    cursor = { createdAt: last.created_at, id: last.id };
    if (orders.length < batch) break;
  }
  return expired;
}
