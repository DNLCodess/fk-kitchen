import type { Metadata } from 'next';
import { JsonLd } from '@/components/seo/json-ld';
import { ContactMap } from '@/components/site/contact-map';
import { SiteShell } from '@/components/site/site-shell';
import { formatPhoneForDisplay, whatsappLink } from '@/lib/phone';
import { formatHour } from '@/lib/store-copy';
import { getStoreSettings } from '@/server/catalog/menu';
import { restaurantJsonLd } from '@/server/seo/jsonld';
import type { StoreSettings } from '@/server/catalog/types';

export const metadata: Metadata = {
  title: 'Contact FK Kitchen',
  description:
    'Find FK Kitchen on Old Ife Road, Ibadan: address, opening hours, WhatsApp and directions for moinmoin delivery and pickup.',
  alternates: { canonical: '/contact' },
  openGraph: { title: 'Contact FK Kitchen', url: '/contact' },
};

const mapsLink = (address: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

export function ContactContent({ settings }: { settings: StoreSettings }) {
  const hasGeo = settings.kitchenLat != null && settings.kitchenLng != null;
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-24 md:px-10">
      <JsonLd data={restaurantJsonLd(settings)} />
      <h1 className="text-[30px] md:text-[36px]">Contact FK Kitchen</h1>
      <address className="mt-3 block not-italic text-[15px] leading-7 text-ink-2">
        <b className="text-ink">FK Kitchen</b>
        <br />
        {settings.kitchenAddress}
        <br />
        Every day, {formatHour(settings.openTime)} to {formatHour(settings.closeTime)}
        <br />
        <a href={whatsappLink(settings.kitchenPhone)} className="underline">
          WhatsApp {formatPhoneForDisplay(settings.kitchenPhone)}
        </a>
      </address>
      <a
        href={mapsLink(settings.kitchenAddress)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-block underline"
      >
        Get directions
      </a>
      <div className="mt-5 overflow-hidden rounded-2xl border border-line">
        {hasGeo ? (
          <ContactMap lat={settings.kitchenLat!} lng={settings.kitchenLng!} />
        ) : (
          <p data-testid="contact-no-map" className="p-4 text-[15px] text-ink-2">
            The map will appear once the kitchen pin is set. Use “Get directions” above in the meantime.
          </p>
        )}
      </div>
    </div>
  );
}

export default async function ContactPage() {
  const settings = await getStoreSettings();
  return (
    <SiteShell settings={settings}>
      <ContactContent settings={settings} />
    </SiteShell>
  );
}
