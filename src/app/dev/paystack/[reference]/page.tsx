import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { formatNaira } from '@/lib/money';
import { createAdminClient } from '@/lib/supabase/admin';
import { usingFakePaystack } from '@/server/payments/paystack';
import { completeFakePayment } from './actions';

export const metadata: Metadata = { title: 'Fake Paystack (development)', robots: { index: false, follow: false } };

/** Development-only fake checkout. 404 whenever a real Paystack key is configured or not local. */
export default function FakePaystackPage(props: PageProps<'/dev/paystack/[reference]'>) {
  return (
    <main className="mx-auto w-full max-w-md px-4 pt-10 pb-16">
      <Suspense fallback={null}>
        <FakeCheckout params={props.params} />
      </Suspense>
    </main>
  );
}

async function FakeCheckout({ params }: { params: Promise<{ reference: string }> }) {
  await connection();
  if (!usingFakePaystack()) notFound();
  const { reference } = await params;
  const { data } = await createAdminClient().from('payments').select('amount_kobo').eq('reference', reference).maybeSingle();
  if (!data) notFound();
  const button = 'h-12 w-full rounded-xl text-[15px] font-semibold whitespace-nowrap';
  return (
    <div className="space-y-4 rounded-2xl border-2 border-dashed border-[var(--gold-deep)] p-5">
      <p className="text-xs font-semibold tracking-wide text-[var(--warn-text)]">DEVELOPMENT ONLY · NOT PAYSTACK</p>
      <h1 className="text-2xl">Fake Paystack checkout</h1>
      <p className="text-[15px] text-ink-2">Reference {reference}</p>
      <p className="text-3xl font-semibold">{formatNaira(Number(data.amount_kobo))}</p>
      <form action={completeFakePayment.bind(null, reference, 'success')}>
        <button className={`${button} bg-forest text-white`}>Pay successfully</button>
      </form>
      <form action={completeFakePayment.bind(null, reference, 'pending')}>
        <button className={`${button} border-[1.5px] border-forest text-forest`}>Leave pending (bank transfer)</button>
      </form>
      <form action={completeFakePayment.bind(null, reference, 'failed')}>
        <button className={`${button} border-[1.5px] border-line text-ink`}>Fail</button>
      </form>
    </div>
  );
}
