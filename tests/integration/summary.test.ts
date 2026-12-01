import { afterAll, expect, test } from 'vitest';
import { healthCheck, todaySummary } from '@/server/admin/summary';
import { adminClient, deleteTestOrders, seedOrder } from './clients';

const db = adminClient();
afterAll(deleteTestOrders);

test('today summary counts a paid order in this environment and its refund', async () => {
  const before = await todaySummary();
  const id = await seedOrder({ env: 'local' });
  await db.rpc('transition_order', { p_order_id: id, p_from: 'pending_payment', p_to: 'paid', p_expected_version: 0, p_actor: 'test' });
  const { data: pay } = await db.from('payments').insert({ order_id: id, reference: `ref-${id}`, amount_kobo: 91371, status: 'success' }).select('id').single();
  await db.from('refunds').insert({ payment_id: pay!.id, amount_kobo: 1000, fault: 'customer', reason: 'test' });
  const after = await todaySummary();
  expect(after.orders - before.orders).toBe(1);
  expect(after.revenueKobo - before.revenueKobo).toBe(90000);
  expect(after.refundsKobo - before.refundsKobo).toBe(1000);
});

test('health check runs its queries and returns plain lines', async () => {
  const h = await healthCheck();
  expect(h.lines.map((l) => l.text)).toContain('Backups: not set up yet');
});
