import type { Metadata } from 'next';
import { JsonLd } from '@/components/seo/json-ld';
import { FaqAccordion } from '@/components/site/faq-accordion';
import { SiteShell } from '@/components/site/site-shell';
import { FAQ } from '@/content/faq';
import { getStoreSettings } from '@/server/catalog/menu';
import { faqJsonLd } from '@/server/seo/jsonld';

export const metadata: Metadata = {
  title: 'Moinmoin FAQ',
  description:
    'Common questions about FK Kitchen moinmoin (moi moi) in Ibadan: delivery areas, pickup, how to pay, and how long orders take.',
  alternates: { canonical: '/faq' },
  openGraph: { title: 'Moinmoin FAQ | FK Kitchen', url: '/faq' },
};

export function FaqContent() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-24 md:px-10">
      <JsonLd data={faqJsonLd(FAQ)} />
      <h1 className="text-[30px] md:text-[36px]">Questions</h1>
      <FaqAccordion items={FAQ} />
      <p className="mt-6 text-[15px] text-ink-2">
        Still stuck? Message us on WhatsApp and we’ll help.
      </p>
    </div>
  );
}

export default async function FaqPage() {
  const settings = await getStoreSettings();
  return (
    <SiteShell settings={settings}>
      <FaqContent />
    </SiteShell>
  );
}
