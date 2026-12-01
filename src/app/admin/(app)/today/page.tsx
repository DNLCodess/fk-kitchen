import { Suspense } from 'react';
import { HealthPanel } from '@/components/admin/health-panel';
import { formatNaira } from '@/lib/money';
import { requireOwner } from '@/server/auth/owner';
import { healthCheck, todaySummary } from '@/server/admin/summary';

export const metadata = { title: 'Today' };

export default function TodayPage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 pt-5">
      <h1 className="mb-4 text-[28px]">Today</h1>
      <Suspense fallback={<p className="text-[17px]">Loading…</p>}>
        <Inner />
      </Suspense>
    </main>
  );
}

async function Inner() {
  await requireOwner();
  const [s, health] = await Promise.all([todaySummary(), healthCheck()]);
  const kpi = (label: string, value: string) => (
    <div className="rounded-2xl bg-soft p-4">
      <p className="font-[family-name:var(--font-display)] text-[28px] font-extrabold tabular-nums">{value}</p>
      <p className="text-[15px] text-[var(--owner-ink-2)]">{label}</p>
    </div>
  );
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        {kpi('Orders', String(s.orders))}
        {kpi('Food and delivery', formatNaira(s.revenueKobo))}
        {kpi('Refunds', formatNaira(s.refundsKobo))}
        {kpi('After refunds', formatNaira(s.netKobo))}
      </div>
      <p className="text-[16px] text-[var(--owner-ink-2)]">Customers also paid {formatNaira(s.processingFeesKobo)} in Paystack fees, which Paystack keeps.</p>
      <HealthPanel health={health} />
    </div>
  );
}
