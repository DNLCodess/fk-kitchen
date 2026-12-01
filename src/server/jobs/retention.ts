import 'server-only';
import { serverEnv } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';

const DAY = 86_400_000;
const DONE_KEEP_DAYS = 7;
/** Dead jobs stay longer: the owner's health panel shows them (spec §15). */
const DEAD_KEEP_DAYS = 30;
const RATE_LIMIT_KEEP_DAYS = 1;

/** Daily housekeeping: the per-minute runner adds ~2,880 jobs a day, and every window adds rate-limit rows. */
export async function purgeOldRows(now = new Date()): Promise<void> {
  const db = createAdminClient();
  const before = (days: number) => new Date(now.getTime() - days * DAY).toISOString();
  const env = serverEnv().appEnv; // only this environment's jobs
  const results = await Promise.all([
    db.from('jobs').delete().eq('env', env).eq('status', 'done').lt('created_at', before(DONE_KEEP_DAYS)),
    db.from('jobs').delete().eq('env', env).eq('status', 'dead').lt('created_at', before(DEAD_KEEP_DAYS)),
    db.from('rate_limits').delete().lt('window_start', before(RATE_LIMIT_KEEP_DAYS)),
  ]);
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(`purge failed: ${failed.error.message}`);
}
