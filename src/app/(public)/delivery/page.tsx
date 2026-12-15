import type { Metadata } from 'next';
import { SiteShell } from '@/components/site/site-shell';
import { getStoreSettings } from '@/server/catalog/menu';
import type { StoreSettings } from '@/server/catalog/types';

export const metadata: Metadata = {
  title: 'Moinmoin delivery in Ibadan',
  description:
    'How FK Kitchen delivers hot moinmoin across Ibadan: delivery areas, how pricing works, and pickup from Old Ife Road.',
  alternates: { canonical: '/delivery' },
  openGraph: { title: 'Moinmoin delivery in Ibadan | FK Kitchen', url: '/delivery' },
};

export function DeliveryContent({ settings }: { settings: StoreSettings }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-24 md:px-10">
      <h1 className="text-[30px] md:text-[36px]">Moinmoin delivery across Ibadan</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
        We deliver hot moinmoin within {settings.deliveryRadiusKm}km of Old Ife Road, including Bodija, Agodi,
        Challenge and the nearby neighbourhoods. Enter your address at checkout to see the exact price and time before
        you pay.
      </p>

      <h2 className="mt-7 text-xl font-extrabold">How it works</h2>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px] text-ink-2">
        <li>Add your moinmoin to the cart and choose Delivery.</li>
        <li>Type your address and drop the pin on the map.</li>
        <li>See the live delivery fee and estimated time, then pay.</li>
        <li>A rider is booked straight away and brings it to your door.</li>
      </ol>

      <h2 className="mt-7 text-xl font-extrabold">Prefer pickup?</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-2">
        Pick up from the kitchen on Old Ife Road instead — choose Pickup at checkout and we’ll have it ready for you.
      </p>
    </div>
  );
}

export default async function DeliveryPage() {
  const settings = await getStoreSettings();
  return (
    <SiteShell settings={settings}>
      <DeliveryContent settings={settings} />
    </SiteShell>
  );
}
