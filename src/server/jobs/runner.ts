import 'server-only';
import { serverEnv } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import { raiseAlert } from '@/server/alerts/alerts';
import { jobDeadHooks, jobHandlers } from './handlers';
import { nextRunDelaySec, type DeadHooks, type JobHandlers } from './queue';

const LOCK_SEC = 60;

/**
 * Drain due jobs until the time budget runs out. Only types with a handler are claimed, so
 * one runner never takes another's jobs. Failures retry on the type's schedule, then go dead.
 */
export async function runDueJobs(opts: { budgetMs?: number; limit?: number; handlers?: JobHandlers; onDead?: DeadHooks } = {}) {
  const handlers = opts.handlers ?? jobHandlers();
  const onDead = opts.onDead ?? jobDeadHooks();
  const types = Object.keys(handlers);
  const result = { done: 0, retried: 0, dead: 0 };
  if (types.length === 0) return result;

  const db = createAdminClient();
  const deadline = Date.now() + (opts.budgetMs ?? 8000);
  while (Date.now() < deadline) {
    const { data: jobs, error } = await db.rpc('claim_jobs_env', {
      p_limit: opts.limit ?? 20,
      p_lock_sec: LOCK_SEC,
      p_types: types,
      p_env: serverEnv().appEnv,
    });
    if (error) throw new Error(`claim_jobs_env failed: ${error.message}`);
    if (!jobs?.length) break;
    for (const job of jobs) {
      try {
        await handlers[job.type]((job.payload ?? {}) as Record<string, unknown>);
        await db.rpc('complete_job', { p_id: job.id });
        result.done += 1;
      } catch (e) {
        const message = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
        const delay = job.attempts >= job.max_attempts ? null : nextRunDelaySec(job.type, job.attempts);
        const retryAt = delay === null ? null : new Date(Date.now() + delay * 1000).toISOString();
        await db.rpc('fail_job', { p_id: job.id, p_error: message, p_retry_at: retryAt });
        if (retryAt) result.retried += 1;
        else {
          result.dead += 1;
          await onDead[job.type]?.((job.payload ?? {}) as Record<string, unknown>, message);
          // Tell the owner, except about a failing alert itself (that would loop).
          if (job.type !== 'send_alert') await raiseAlert('dead_job', job.id, { detail: `${job.type} failed after ${job.attempts} tries: ${message}` });
        }
      }
    }
  }
  return result;
}
