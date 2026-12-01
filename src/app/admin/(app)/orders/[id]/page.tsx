import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireOwner } from '@/server/auth/owner';
import { loadOrderDetail } from '@/server/admin/orders';
import { OrderDetailClient } from './order-detail-client';

export default function OrderPage(props: PageProps<'/admin/orders/[id]'>) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 pt-4">
      <Link href="/admin/orders" className="inline-flex h-12 items-center text-[17px] font-semibold text-forest">
        ‹ All orders
      </Link>
      <Suspense fallback={<p className="text-[17px]">Loading order…</p>}>
        <Order params={props.params} />
      </Suspense>
    </main>
  );
}

async function Order({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner();
  const order = await loadOrderDetail((await params).id);
  if (!order) notFound();
  return <OrderDetailClient order={order} />;
}
