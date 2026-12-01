const UNPAID = ['pending_payment', 'expired'];

export type Summary = { orders: number; revenueKobo: number; processingFeesKobo: number; refundsKobo: number; netKobo: number };

/**
 * Today's numbers for the owner (FR-28). Revenue is food + delivery on paid-or-later orders;
 * Paystack fees are shown separately (the customer paid them); refunds net out.
 */
export function summarise(
  orders: { status: string; subtotalKobo: number; deliveryFeeKobo: number; processingFeeKobo: number }[],
  refunds: { amountKobo: number; status: string }[],
): Summary {
  const paid = orders.filter((o) => !UNPAID.includes(o.status));
  const revenueKobo = paid.reduce((s, o) => s + o.subtotalKobo + o.deliveryFeeKobo, 0);
  const processingFeesKobo = paid.reduce((s, o) => s + o.processingFeeKobo, 0);
  const refundsKobo = refunds.filter((r) => r.status !== 'failed').reduce((s, r) => s + r.amountKobo, 0);
  return { orders: paid.length, revenueKobo, processingFeesKobo, refundsKobo, netKobo: revenueKobo - refundsKobo };
}

export type HealthCounts = { deadJobs: number; webhookErrors24h: number; stalePending: number; lastJobRunAt: string | null };
export type Health = { ok: boolean; lines: { ok: boolean; text: string }[] };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Plain-language system check (§15), for an owner who isn't technical. */
export function assessHealth(c: HealthCounts, now: Date): Health {
  const lines: Health['lines'] = [];
  lines.push(
    c.webhookErrors24h === 0 && c.stalePending === 0
      ? { ok: true, text: 'Payments: OK' }
      : {
          ok: false,
          text: [
            c.webhookErrors24h ? `${plural(c.webhookErrors24h, 'payment message', 'payment messages')} from Paystack could not be processed today.` : '',
            c.stalePending ? `${plural(c.stalePending, 'order has', 'orders have')} been waiting for payment for over 30 minutes.` : '',
          ]
            .filter(Boolean)
            .join(' '),
        },
  );
  lines.push(
    c.deadJobs === 0
      ? { ok: true, text: 'Background tasks: OK' }
      : { ok: false, text: `${plural(c.deadJobs, 'background task', 'background tasks')} failed. Check them or contact your developer.` },
  );
  const idleMin = c.lastJobRunAt ? Math.floor((now.getTime() - new Date(c.lastJobRunAt).getTime()) / 60_000) : null;
  lines.push(
    idleMin !== null && idleMin <= 5
      ? { ok: true, text: 'Automatic payment checks: running' }
      : { ok: false, text: idleMin === null ? 'Automatic payment checks have not run yet.' : `Background checks have not run for ${idleMin} minutes. Contact your developer.` },
  );
  lines.push({ ok: true, text: 'Backups: not set up yet' });
  return { ok: lines.every((l) => l.ok), lines };
}
