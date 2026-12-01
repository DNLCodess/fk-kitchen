import 'server-only';
import { serverEnv } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import { lagosDateAt } from '@/lib/time';
import { assessHealth, summarise, type Health, type Summary } from './summary-rules';

/** Today's orders and refunds in Lagos time, this environment only. */
export async function todaySummary(now = new Date()): Promise<Summary> {
  const db = createAdminClient();
  const since = lagosDateAt(now, '00:00').toISOString();
  const env = serverEnv().appEnv;
  const [{ data: orders }, { data: refunds }] = await Promise.all([
    db.from('orders').select('status, subtotal_kobo, delivery_fee_kobo, processing_fee_kobo').eq('env', env).gte('paid_at', since),
    db.from('refunds').select('amount_kobo, status, payments!inner(orders!inner(env))').eq('payments.orders.env', env).gte('created_at', since),
  ]);
  return summarise(
    (orders ?? []).map((o) => ({ status: o.status, subtotalKobo: Number(o.subtotal_kobo), deliveryFeeKobo: Number(o.delivery_fee_kobo), processingFeeKobo: Number(o.processing_fee_kobo) })),
    (refunds ?? []).map((r) => ({ amountKobo: Number(r.amount_kobo), status: r.status })),
  );
}

export async function healthCheck(now = new Date()): Promise<Health> {
  const db = createAdminClient();
  const env = serverEnv().appEnv;
  const dayAgo = new Date(now.getTime() - 86_400_000).toISOString();
  const halfHourAgo = new Date(now.getTime() - 30 * 60_000).toISOString();
  const [dead, webhookErrors, stale, lastRun] = await Promise.all([
    db.from('jobs').select('*', { count: 'exact', head: true }).eq('env', env).eq('status', 'dead'),
    db.from('webhook_events').select('*', { count: 'exact', head: true }).not('error', 'is', null).gte('received_at', dayAgo),
    db.from('orders').select('*', { count: 'exact', head: true }).eq('env', env).eq('status', 'pending_payment').lt('created_at', halfHourAgo),
    db.from('jobs').select('updated_at').eq('env', env).eq('status', 'done').order('updated_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  return assessHealth(
    { deadJobs: dead.count ?? 0, webhookErrors24h: webhookErrors.count ?? 0, stalePending: stale.count ?? 0, lastJobRunAt: lastRun.data?.updated_at ?? null },
    now,
  );
}
