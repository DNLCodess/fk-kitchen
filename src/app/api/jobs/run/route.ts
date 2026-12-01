import { timingSafeEqual } from 'node:crypto';
import { serverEnv } from '@/lib/env';
import { enqueueJob } from '@/server/jobs/queue';
import { runDueJobs } from '@/server/jobs/runner';

function authorised(given: string | null): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(serverEnv().jobsSecret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Called every minute by pg_cron (deploy) or `pnpm jobs:tick` (local). */
export async function POST(request: Request) {
  if (!authorised(request.headers.get('x-jobs-secret'))) return new Response('Unauthorized', { status: 401 });
  // Periodic work, at most once per minute however often the runner is hit.
  const minute = new Date().toISOString().slice(0, 16);
  await enqueueJob('reconcile_payments', {}, { dedupeKey: `reconcile:${minute}` });
  await enqueueJob('expire_orders', {}, { dedupeKey: `expire:${minute}` });
  await enqueueJob('purge_old_rows', {}, { dedupeKey: `purge:${minute.slice(0, 10)}` }); // once a day
  // Rider status fallback every 2 minutes (spec §12 poll_delivery_status).
  const window = Math.floor(Date.now() / 120_000);
  await enqueueJob('poll_deliveries', {}, { dedupeKey: `poll_deliveries:${window}` });
  const result = await runDueJobs({ budgetMs: 8000 });
  return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
