import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

/** Fixed-window limit, counted atomically in Postgres (spec NFR-S3). */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<{ ok: boolean; retryAfterSec: number }> {
  const { data, error } = await createAdminClient()
    .rpc('hit_rate_limit', { p_key: key, p_window_sec: windowSec, p_limit: limit })
    .single();
  if (error || !data) throw new Error(`Rate limit check failed: ${error?.message ?? 'no result'}`);
  return { ok: data.allowed, retryAfterSec: data.retry_after_sec };
}
