import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

export type JobType = 'process_paystack_event' | 'reconcile_payments' | 'expire_orders';
export type JobHandler = (payload: Record<string, unknown>) => Promise<void>;
export type JobHandlers = Record<string, JobHandler>;

/** Seconds to wait before each retry (spec §12). Index 0 is the wait after the first failure. */
const SCHEDULES: Partial<Record<string, number[]>> = {
  process_paystack_event: [60, 120, 300, 600, 1800],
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
      run_at: (opts.runAt ?? new Date()).toISOString(),
      max_attempts: opts.maxAttempts ?? maxAttemptsFor(type),
    });
  if (error && error.code !== '23505') throw new Error(`Could not enqueue ${type}: ${error.message}`);
}
