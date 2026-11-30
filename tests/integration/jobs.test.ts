import { afterAll, describe, expect, test } from 'vitest';
import { POST } from '@/app/api/jobs/run/route';
import { enqueueJob } from '@/server/jobs/queue';
import { runDueJobs } from '@/server/jobs/runner';
import { adminClient } from './clients';

const db = adminClient();
const T = `test_${Date.now()}`;
afterAll(async () => {
  await db.from('jobs').delete().like('type', 'test_%');
});

const jobsOf = async (type: string) => (await db.from('jobs').select('*').eq('type', type)).data!;

describe('job queue', () => {
  test('claim is exclusive under concurrency', async () => {
    const type = `${T}_claim`;
    await db.from('jobs').insert(Array.from({ length: 5 }, (_, i) => ({ type, payload: { test: true, i } })));
    const claims = await Promise.all([0, 1, 2].map(() => db.rpc('claim_jobs', { p_limit: 5, p_lock_sec: 60, p_types: [type] })));
    const ids = claims.flatMap((c) => (c.data ?? []).map((j: { id: number }) => j.id));
    expect(ids).toHaveLength(5);
    expect(new Set(ids).size).toBe(5);
  });

  test('successful handler marks the job done', async () => {
    const type = `${T}_ok`;
    await enqueueJob(type as never, { test: true });
    const ran: unknown[] = [];
    const res = await runDueJobs({ handlers: { [type]: async (p) => void ran.push(p) } });
    expect(res.done).toBeGreaterThanOrEqual(1);
    expect(ran).toEqual([{ test: true }]);
    expect((await jobsOf(type))[0].status).toBe('done');
  });

  test('failing handler retries then goes dead', async () => {
    const type = `${T}_fail`;
    await enqueueJob(type as never, { test: true }, { maxAttempts: 2 });
    const handlers = { [type]: async () => { throw new Error('boom'); } };
    expect(await runDueJobs({ handlers })).toMatchObject({ retried: 1 });
    let [job] = await jobsOf(type);
    expect(job.status).toBe('queued');
    expect(new Date(job.run_at).getTime()).toBeGreaterThan(Date.now());
    await db.from('jobs').update({ run_at: new Date(Date.now() - 60_000).toISOString() }).eq('id', job.id);
    expect(await runDueJobs({ handlers })).toMatchObject({ dead: 1 });
    [job] = await jobsOf(type);
    expect(job.status).toBe('dead');
    expect(job.last_error).toContain('boom');
  });

  test('dedupe key prevents double enqueue', async () => {
    const type = `${T}_dedupe`;
    await enqueueJob(type as never, { test: true }, { dedupeKey: `${type}:1` });
    await enqueueJob(type as never, { test: true }, { dedupeKey: `${type}:1` });
    expect(await jobsOf(type)).toHaveLength(1);
  });

  test('a runner never claims another environment\'s jobs (local tests must not touch production)', async () => {
    const type = `${T}_env`;
    await db.from('jobs').insert({ type, payload: { test: true }, env: 'production' });
    const ran: unknown[] = [];
    await runDueJobs({ handlers: { [type]: async (p) => void ran.push(p) } });
    expect(ran).toEqual([]);
    expect((await jobsOf(type))[0].status).toBe('queued');
  });

  test('enqueued jobs are tagged with this environment', async () => {
    const type = `${T}_tag`;
    await enqueueJob(type as never, { test: true });
    expect((await jobsOf(type))[0].env).toBe('local');
  });

  test('a job type with no handler is never claimed', async () => {
    const type = `${T}_orphan`;
    await enqueueJob(type as never, { test: true });
    await runDueJobs({ handlers: {} });
    expect((await jobsOf(type))[0].status).toBe('queued');
  });
});

describe('POST /api/jobs/run', () => {
  test('rejects a wrong secret with 401', async () => {
    const res = await POST(new Request('http://localhost/api/jobs/run', { method: 'POST', headers: { 'x-jobs-secret': 'wrong' } }));
    expect(res.status).toBe(401);
  });
  test('rejects a missing secret with 401', async () => {
    const res = await POST(new Request('http://localhost/api/jobs/run', { method: 'POST' }));
    expect(res.status).toBe(401);
  });
});
