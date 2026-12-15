import { Suspense } from 'react';
import { serverEnv } from '@/lib/env';
import { requireOwner } from '@/server/auth/owner';
import { loadBoard } from '@/server/admin/orders';
import { healthCheck } from '@/server/admin/summary';
import { getStoreSettingsFresh } from '@/server/catalog/fresh';
import { BoardClient } from './board-client';

export const metadata = { title: 'Orders' };

export default function OrdersPage() {
  return (
    <Suspense fallback={<p className="p-4 text-[17px]">Loading orders…</p>}>
      <Orders />
    </Suspense>
  );
}

async function Orders() {
  await requireOwner();
  const [initial, settings, health] = await Promise.all([loadBoard(), getStoreSettingsFresh(), healthCheck()]);
  const issue = health.lines.find((l) => !l.ok && !l.text.startsWith('Automatic payment checks have not run yet'))?.text ?? null;
  return <BoardClient initial={initial} accepting={settings.acceptingOrders} env={serverEnv().appEnv} healthIssue={issue} deliveryEnabled={settings.deliveryEnabled} />;
}
