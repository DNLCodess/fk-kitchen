import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { TrackStatus } from '@/components/tracking/track-status';
import { verifyOrderPayment } from '@/server/payments/verify-order';
import { getTrackingView, orderIdForToken } from '@/server/tracking/tracking';

export const metadata: Metadata = { title: 'Your order', robots: { index: false, follow: false } };

export default function TrackPage(props: PageProps<'/track/[token]'>) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 pt-6 pb-16">
      <Link href="/" className="text-sm font-semibold text-forest underline">
        FK Kitchen menu
      </Link>
      <div className="mt-4">
        <Suspense fallback={<p className="text-ink-2">Loading your order…</p>}>
          <Track params={props.params} />
        </Suspense>
      </div>
    </main>
  );
}

async function Track({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  let view = await getTrackingView(token);
  if (!view) notFound();
  // Verify-on-return (spec §10.2 path 2): the customer just came back from Paystack.
  if (view.paymentState === 'awaiting' || view.paymentState === 'pending_bank') {
    const id = await orderIdForToken(token);
    if (id) {
      try {
        await verifyOrderPayment(id, 'verify');
        view = (await getTrackingView(token)) ?? view;
      } catch (e) {
        console.error('[track] verify-on-return failed', e instanceof Error ? e.message : e);
      }
    }
  }
  return <TrackStatus token={token} initial={view} />;
}
