import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireOwner } from '@/server/auth/owner';
import { loadOrderDetail } from '@/server/admin/orders';
import { CancelClient } from './cancel-client';

export const metadata = { title: 'Cancel order' };

export default function CancelPage(props: PageProps<'/admin/orders/[id]/cancel'>) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 pt-4">
      <Suspense fallback={<p className="text-[17px]">Loading…</p>}>
        <Inner params={props.params} />
      </Suspense>
    </main>
  );
}

async function Inner({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner();
  const order = await loadOrderDetail((await params).id);
  if (!order) notFound();
  const refundedKobo = order.refunds.filter((r) => r.status !== 'failed').reduce((s, r) => s + r.amountKobo, 0);
  return (
    <>
      <Link href={`/admin/orders/${order.id}`} className="inline-flex h-12 items-center text-[17px] font-semibold text-forest">
        ‹ Back to {order.ref}
      </Link>
      <h1 className="mb-4 text-[30px] leading-tight">Cancel {order.ref}</h1>
      <CancelClient order={{ id: order.id, ref: order.ref, version: order.version, totalKobo: order.totalKobo, processingFeeKobo: order.processingFeeKobo, refundedKobo }} />
    </>
  );
}
