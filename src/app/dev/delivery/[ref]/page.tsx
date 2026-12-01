import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { serverEnv } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import type { NormalizedStatus } from '@/server/delivery/types';
import { pushMockStatus } from './actions';

export const metadata: Metadata = { title: 'Mock delivery (development)', robots: { index: false, follow: false } };

const STEPS: { status: NormalizedStatus; label: string }[] = [
  { status: 'rider_assigned', label: 'Rider assigned' },
  { status: 'picked_up', label: 'Picked up' },
  { status: 'delivered', label: 'Delivered' },
  { status: 'failed', label: 'Drop-off failed' },
  { status: 'cancelled', label: 'Rider cancelled' },
];

/** Development-only stand-in for the delivery company's rider app. 404 unless local with the mock. */
export default function MockDeliveryPage(props: PageProps<'/dev/delivery/[ref]'>) {
  return (
    <main className="mx-auto w-full max-w-md px-4 pt-10 pb-16">
      <Suspense fallback={null}>
        <MockRider params={props.params} />
      </Suspense>
    </main>
  );
}

async function MockRider({ params }: { params: Promise<{ ref: string }> }) {
  await connection();
  if (serverEnv().appEnv !== 'local' || serverEnv().deliveryProvider !== 'mock') notFound();
  const { ref } = await params;
  const db = createAdminClient();
  const { data: order } = await db.from('orders').select('id, status').eq('public_ref', ref).maybeSingle();
  if (!order) notFound();
  const { data: d } = await db
    .from('deliveries')
    .select('provider, provider_ref, status, rider_name')
    .eq('order_id', order.id)
    .not('status', 'in', '(failed,cancelled)')
    .maybeSingle();
  return (
    <div className="space-y-4 rounded-2xl border-2 border-dashed border-[var(--gold-deep)] p-5">
      <p className="text-xs font-semibold tracking-wide text-[var(--warn-text)]">DEVELOPMENT ONLY · NOT A DELIVERY COMPANY</p>
      <h1 className="text-2xl">Mock rider for {ref}</h1>
      <p className="text-[15px]">
        Order: <b>{order.status}</b> · Delivery: <b>{d ? d.status : 'not booked yet'}</b>
        {d?.rider_name ? ` · ${d.rider_name}` : ''}
      </p>
      {d?.provider_ref && d.provider !== 'manual' ? (
        STEPS.map((s) => (
          <form key={s.status} action={pushMockStatus.bind(null, ref, d.provider_ref!, d.provider, s.status)}>
            <button className="h-12 w-full rounded-xl border-[1.5px] border-forest text-[15px] font-semibold whitespace-nowrap text-forest">{s.label}</button>
          </form>
        ))
      ) : (
        <p className="text-[15px] text-ink-2">No mock booking for this order (own rider, or not booked yet).</p>
      )}
    </div>
  );
}
