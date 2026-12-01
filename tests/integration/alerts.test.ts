import { afterAll, describe, expect, test } from 'vitest';
import { raiseAlert } from '@/server/alerts/alerts';
import { runDueJobs } from '@/server/jobs/runner';
import { adminClient } from './clients';

const db = adminClient();
const marker = `test-${Date.now()}`;
afterAll(async () => {
  await db.from('jobs').delete().like('dedupe_key', `alert:%${marker}%`);
  await db.from('jobs').delete().like('type', 'test_%');
});

describe('owner alerts', () => {
  test('the same alert is queued once even if raised twice', async () => {
    await raiseAlert('amount_mismatch', `${marker}-a`, { ref: 'FK-4M8D', detail: 'Paystack reported ₦1 but the order total is ₦913.71.' });
    await raiseAlert('amount_mismatch', `${marker}-a`, { ref: 'FK-4M8D', detail: 'again' });
    const { data } = await db.from('jobs').select('type, payload').eq('dedupe_key', `alert:amount_mismatch:${marker}-a`);
    expect(data).toHaveLength(1);
    expect(data![0].type).toBe('send_alert');
  });

  test('a job that goes dead raises an alert; a dead send_alert does not', async () => {
    const type = `test_${Date.now()}_dies`;
    await db.from('jobs').insert({ type, payload: { test: true, marker }, env: 'local', max_attempts: 1 });
    await runDueJobs({ handlers: { [type]: async () => { throw new Error('boom'); } } });
    const { data: dead } = await db.from('jobs').select('id').eq('type', type).single();
    const { count } = await db.from('jobs').select('*', { count: 'exact', head: true }).eq('dedupe_key', `alert:dead_job:${dead!.id}`);
    expect(count).toBe(1);
    await db.from('jobs').delete().eq('dedupe_key', `alert:dead_job:${dead!.id}`);

    await db.from('jobs').insert({ type: 'send_alert', payload: { test: true, marker }, env: 'local', max_attempts: 1 });
    await runDueJobs({ handlers: { send_alert: async () => { throw new Error('mail down'); } } });
    const { data: deadAlert } = await db.from('jobs').select('id').eq('type', 'send_alert').contains('payload', { marker }).single();
    const { count: loop } = await db.from('jobs').select('*', { count: 'exact', head: true }).eq('dedupe_key', `alert:dead_job:${deadAlert!.id}`);
    expect(loop).toBe(0);
    await db.from('jobs').delete().eq('id', deadAlert!.id);
  });
});
