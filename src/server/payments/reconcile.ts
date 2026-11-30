import 'server-only';
import { PENDING_GRACE_MIN } from '@/config/payments';
import { ConflictError } from '@/lib/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { transitionOrder } from '@/server/orders/transition';
import { PaystackUnavailableError } from './paystack/types';
import { isVerifyDue } from './reconcile-schedule';
import { verifyOrderPayment } from './verify-order';

const MIN = 60_000;
const BATCH = 50;

/**
 * Third path to 'paid' (spec §10.2): ask Paystack about recent unpaid orders on a schedule, so an
 * order is confirmed even if the webhook never arrives and the customer never comes back.
 */
export async function reconcilePayments(now = new Date()): Promise<{ checked: number; paid: number }> {
  const db = createAdminClient();
  const since = new Date(now.getTime() - (PENDING_GRACE_MIN + 5) * MIN).toISOString();
  const { data: orders, error } = await db
    .from('orders')
    .select('id, created_at, expires_at, payments(kind, status, verify_count, last_verified_at)')
    .in('status', ['pending_payment', 'expired'])
    .gte('created_at', since)
    .order('created_at')
    .limit(BATCH);
  if (error) throw new Error(`reconcile: ${error.message}`);

  let checked = 0;
  let paid = 0;
  for (const o of orders ?? []) {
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
      if (e instanceof PaystackUnavailableError) break; // Paystack is down: try again next tick
      console.error('[reconcile] order', o.id, e instanceof Error ? e.message : e);
    }
  }
  return { checked, paid };
}

/**
 * Expire unpaid orders (spec FR-14): after expires_at, unless Paystack says the payment is still
 * in progress, in which case wait until the 90-minute grace runs out.
 */
export async function expireOrders(now = new Date()): Promise<number> {
  const db = createAdminClient();
  const { data: orders, error } = await db
    .from('orders')
    .select('id, version, fulfillment, created_at, payments(kind, status)')
    .eq('status', 'pending_payment')
    .lte('expires_at', now.toISOString())
    .limit(BATCH);
  if (error) throw new Error(`expire: ${error.message}`);

  let expired = 0;
  for (const o of orders ?? []) {
    const pending = o.payments.some((p) => p.kind === 'order' && p.status === 'pending');
    const graceOver = now.getTime() - new Date(o.created_at).getTime() >= PENDING_GRACE_MIN * MIN;
    if (pending && !graceOver) continue;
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
  return expired;
}
