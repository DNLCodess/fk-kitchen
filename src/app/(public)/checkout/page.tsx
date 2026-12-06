import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { CheckoutFlow } from '@/components/checkout/checkout-flow';
import { getMenu, getStoreSettings } from '@/server/catalog/menu';
import { getStoreNow } from '@/server/store/now';
import { previewAction } from './actions';

export const metadata: Metadata = { title: 'Checkout', robots: { index: false, follow: false } };

export default function CheckoutPage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 pt-5 pb-16">
      <Link href="/" className="text-sm font-semibold text-forest underline">
        Back to the menu
      </Link>
      <div className="mt-4">
        <Suspense fallback={<p className="text-ink-2">Loading checkout…</p>}>
          <Checkout />
        </Suspense>
      </div>
    </main>
  );
}

async function Checkout() {
  const [menu, settings] = await Promise.all([getMenu(), getStoreSettings()]);
  const { state, copy } = await getStoreNow(settings);
  return (
    <CheckoutFlow
      menu={menu}
      isOpen={state.isOpen}
      closedMessage={copy.closed}
      kitchenAddress={settings.kitchenAddress}
      kitchenPhone={settings.kitchenPhone}
      prepMinutes={settings.prepBufferMin}
      preview={previewAction}
      kitchen={settings.kitchenLat !== null && settings.kitchenLng !== null ? { lat: settings.kitchenLat, lng: settings.kitchenLng } : null}
    />
  );
}
