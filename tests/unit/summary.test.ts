import { describe, expect, test } from 'vitest';
import { assessHealth, summarise } from '@/server/admin/summary-rules';

const ord = (status: string, subtotal: number, fee = 0, delivery = 0) => ({ status, subtotalKobo: subtotal, deliveryFeeKobo: delivery, processingFeeKobo: fee });

describe('today summary (FR-28)', () => {
  test('counts paid-or-later orders, not unpaid ones', () => {
    const s = summarise([ord('paid', 90000, 1371), ord('picked_up', 50000, 761), ord('pending_payment', 70000), ord('expired', 70000)], []);
    expect(s).toEqual({ orders: 2, revenueKobo: 140000, processingFeesKobo: 2132, refundsKobo: 0, netKobo: 140000 });
  });
  test('a cancelled order refunded in full nets out', () => {
    const s = summarise([ord('cancelled', 90000, 1371)], [{ amountKobo: 91371, status: 'processed' }]);
    expect(s.orders).toBe(1);
    expect(s.netKobo).toBe(90000 - 91371);
  });
  test('failed refunds are not counted', () => {
    expect(summarise([ord('paid', 90000)], [{ amountKobo: 5000, status: 'failed' }]).refundsKobo).toBe(0);
  });
});

describe('system check (§15)', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  const fine = { deadJobs: 0, webhookErrors24h: 0, stalePending: 0, lastJobRunAt: '2026-12-01T11:58:00Z' };
  test('all clear', () => {
    const h = assessHealth(fine, now);
    expect(h.ok).toBe(true);
    expect(h.lines.map((l) => l.text)).toContain('Payments: OK');
  });
  test('failed background tasks are called out in plain words', () => {
    const h = assessHealth({ ...fine, deadJobs: 3 }, now);
    expect(h.ok).toBe(false);
    expect(h.lines.map((l) => l.text)).toContain('3 background tasks failed. Check them or contact your developer.');
  });
  test('no background run for over 5 minutes means the scheduler is down', () => {
    const h = assessHealth({ ...fine, lastJobRunAt: '2026-12-01T11:50:00Z' }, now);
    expect(h.ok).toBe(false);
    expect(h.lines.some((l) => /Background checks have not run for 10 minutes/.test(l.text))).toBe(true);
  });
  test('backups are reported as not set up yet (phase 6)', () => {
    expect(assessHealth(fine, now).lines.map((l) => l.text)).toContain('Backups: not set up yet');
  });
});
