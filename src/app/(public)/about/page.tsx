import type { Metadata } from 'next';
import { SiteShell } from '@/components/site/site-shell';
import { getStoreSettings } from '@/server/catalog/menu';
import type { StoreSettings } from '@/server/catalog/types';
import { formatHour } from '@/lib/store-copy';

export const metadata: Metadata = {
  title: 'About FK Kitchen',
  description:
    'The story of FK Kitchen — moinmoin (moi moi) steamed in leaves the Ibadan way, from a kitchen on Old Ife Road.',
  alternates: { canonical: '/about' },
  openGraph: { title: 'About FK Kitchen', url: '/about' },
};

const mapsLink = (address: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

export function AboutContent({ settings }: { settings: StoreSettings }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-24 md:px-10">
      <h1 className="text-[30px] md:text-[36px]">Moinmoin the Ibadan way</h1>
      <p data-testid="about-story" className="mt-3 text-[15px] leading-relaxed text-ink-2">
        {/* Owner: replace with the real story — who started FK Kitchen, when, and what makes the moinmoin different. */}
        FK Kitchen makes moinmoin — moi moi, moyin moyin, olele — the traditional Ibadan way: peeled beans, fresh
        peppers and onions, steamed in moinmoin leaves. [Your story goes here.]
      </p>
      <section className="mt-6 rounded-2xl border border-line p-4">
        <h2 className="text-lg font-extrabold">Visit the kitchen</h2>
        <address className="mt-1 block not-italic text-[15px] text-ink-2">
          {settings.kitchenAddress}
          <br />
          Every day, {formatHour(settings.openTime)} to {formatHour(settings.closeTime)}
        </address>
        <a
          href={mapsLink(settings.kitchenAddress)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-block underline"
        >
          Get directions
        </a>
      </section>
    </div>
  );
}

export default async function AboutPage() {
  const settings = await getStoreSettings();
  return (
    <SiteShell settings={settings}>
      <AboutContent settings={settings} />
    </SiteShell>
  );
}
