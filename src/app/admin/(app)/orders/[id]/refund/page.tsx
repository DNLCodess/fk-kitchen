import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireOwner } from '@/server/auth/owner';
import { loadOrderDetail } from '@/server/admin/orders';
import { CancelClient } from '../cancel/cancel-client';

export const metadata = { title: 'Refund order' };

export default function RefundPage(props: PageProps<'/admin/orders/[id]/refund'>) {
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
      <h1 className="mb-4 text-[30px] leading-tight">Refund {order.ref}</h1>
      <CancelClient mode="refund" order={{ id: order.id, ref: order.ref, version: order.version, totalKobo: order.totalKobo, processingFeeKobo: order.processingFeeKobo, refundedKobo }} />
    </>
  );
}
