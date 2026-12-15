import 'server-only';
import { serverEnv } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';

export type JobType =
  | 'process_paystack_event'
  | 'reconcile_payments'
  | 'expire_orders'
  | 'purge_old_rows'
  | 'process_refund'
  | 'send_alert'
  | 'book_delivery'
  | 'process_delivery_event'
  | 'poll_deliveries';
export type JobHandler = (payload: Record<string, unknown>) => Promise<void>;
export type JobHandlers = Record<string, JobHandler>;
/** Called once when a job of that type goes dead (spec §12 "On final failure"). */
export type DeadHooks = Record<string, (payload: Record<string, unknown>, lastError: string) => Promise<void>>;

/** Seconds to wait before each retry (spec §12). Index 0 is the wait after the first failure. */
const SCHEDULES: Partial<Record<string, number[]>> = {
  process_paystack_event: [60, 120, 300, 600, 1800],
  book_delivery: [30, 60, 120, 300, 600],
  process_delivery_event: [60, 120, 300, 600, 1800],
};
const DEFAULT_SCHEDULE = [60, 300, 900];
const scheduleFor = (type: string) => SCHEDULES[type] ?? DEFAULT_SCHEDULE;

/** Delay before retrying after `attempts` failed runs, or null when the job should go dead. */
export function nextRunDelaySec(type: string, attempts: number): number | null {
  return scheduleFor(type)[attempts - 1] ?? null;
}

/** The first try plus every scheduled retry. */
export function maxAttemptsFor(type: string): number {
  return scheduleFor(type).length + 1;
}

/** Insert a job. A duplicate dedupe key is ignored (the work is already queued or done). */
export async function enqueueJob(
  type: JobType,
  payload: Record<string, unknown>,
  opts: { dedupeKey?: string; runAt?: Date; maxAttempts?: number } = {},
): Promise<void> {
  const { error } = await createAdminClient()
    .from('jobs')
    .insert({
      type,
      payload: payload as never,
      dedupe_key: opts.dedupeKey ?? null,
      // Without an explicit time, the database's now() decides: app and DB clocks can drift.
      ...(opts.runAt ? { run_at: opts.runAt.toISOString() } : {}),
      max_attempts: opts.maxAttempts ?? maxAttemptsFor(type),
      // Each environment runs only its own jobs (local/preview share this database with production).
      env: serverEnv().appEnv,
    });
  if (error && error.code !== '23505') throw new Error(`Could not enqueue ${type}: ${error.message}`);
}
