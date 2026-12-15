import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Leaf } from '@/components/brand/leaf';
import { ItemAddBar } from '@/components/menu/item-add-bar';
import { MenuPhoto } from '@/components/menu/menu-photo';
import { formatNaira } from '@/lib/money';
import { seoDescription, seoTitle } from '@/server/catalog/seo';
import { JsonLd } from '@/components/seo/json-ld';
import { ShareButton } from '@/components/site/share-button';
import { breadcrumbJsonLd, menuItemJsonLd } from '@/server/seo/jsonld';
import { withFullStop } from '@/lib/store-copy';
import { getMenu, getMenuItem, getStoreSettings } from '@/server/catalog/menu';
import type { MenuItem, StoreSettings } from '@/server/catalog/types';
import { getStoreNow } from '@/server/store/now';
import { Suspense } from 'react';

export async function generateStaticParams() {
  return (await getMenu()).map((m) => ({ slug: m.slug }));
}

export async function generateMetadata(props: PageProps<'/menu/[slug]'>): Promise<Metadata> {
  const { slug } = await props.params;
  const item = await getMenuItem(slug);
  if (!item) return {};
  const canonical = `/menu/${item.slug}`;
  return {
    title: seoTitle(item),
    description: seoDescription(item),
    alternates: { canonical },
    openGraph: {
      type: 'website',
      title: seoTitle(item),
      description: seoDescription(item),
      url: canonical,
      images: [`${canonical}/opengraph-image`],
    },
    twitter: { card: 'summary_large_image', title: seoTitle(item), description: seoDescription(item) },
  };
}

export default async function MenuItemPage(props: PageProps<'/menu/[slug]'>) {
  const { slug } = await props.params;
  const [item, menu, settings] = await Promise.all([getMenuItem(slug), getMenu(), getStoreSettings()]);
  if (!item) notFound();

  return (
    <main className="mx-auto w-full max-w-xl pb-32">
      <JsonLd
        data={[
          menuItemJsonLd(item),
          breadcrumbJsonLd([
            { name: 'Home', path: '/' },
            { name: 'Menu', path: '/menu' },
            { name: `${item.name} moinmoin`, path: `/menu/${item.slug}` },
          ]),
        ]}
      />
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-white px-4 py-3.5">
        <Link href="/#menu" aria-label="Back to the menu" className="flex h-10 w-10 items-center justify-center rounded-full bg-soft text-lg">
          ‹
        </Link>
        <b className="text-base">Menu</b>
      </div>
      <MenuPhoto src={item.imagePath} alt={`${item.name} moinmoin`} sizes="(min-width: 640px) 576px, 100vw" className="h-[260px]" />
      <div className="px-4 pt-4">
        {item.badge && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gold-tint)] py-0.5 pr-2.5 pl-1.5 text-xs font-semibold text-[var(--gold-text)]">
            <Leaf variant="gold" size={15} />
            {item.badge}
          </span>
        )}
        <h1 className="mt-2.5 mb-1 text-[30px] leading-tight">{item.name} moinmoin</h1>
        <p className="text-xl font-semibold">{formatNaira(item.priceKobo)}</p>
        {item.description && <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{withFullStop(item.description)} Steamed in leaves the Ibadan way.</p>}
        <div className="mt-3">
          <ShareButton url={`/menu/${item.slug}`} title={`${item.name} moinmoin — FK Kitchen`} />
        </div>
      </div>
      <Suspense fallback={null}>
        <ItemAddBarNow item={item} menu={menu} settings={settings} />
      </Suspense>
    </main>
  );
}

async function ItemAddBarNow({ item, menu, settings }: { item: MenuItem; menu: MenuItem[]; settings: StoreSettings }) {
  const { state, copy } = await getStoreNow(settings);
  return <ItemAddBar item={item} menu={menu} canOrder={state.isOpen} closedMessage={copy.closed ?? 'Not taking orders'} />;
}
