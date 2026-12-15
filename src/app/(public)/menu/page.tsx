import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CartDock } from '@/components/cart/cart-dock';
import { FeaturedCard } from '@/components/menu/featured-card';
import { MenuRow } from '@/components/menu/menu-row';
import { JsonLd } from '@/components/seo/json-ld';
import { SiteShell } from '@/components/site/site-shell';
import { getMenu, getStoreSettings } from '@/server/catalog/menu';
import { menuJsonLd } from '@/server/seo/jsonld';
import type { MenuItem, StoreSettings } from '@/server/catalog/types';
import { getStoreNow } from '@/server/store/now';

export const metadata: Metadata = {
  title: 'Moinmoin menu',
  description:
    'The full FK Kitchen menu: moinmoin steamed in leaves the Ibadan way, from Old Ife Road. See every wrap and filling, with prices, and order for delivery or pickup.',
  alternates: { canonical: '/menu' },
  openGraph: { title: 'Moinmoin menu | FK Kitchen', url: '/menu' },
};

/** Static header + structured data — prerendered, no per-request clock. */
export function MenuContent({ menu }: { menu: MenuItem[] }) {
  return (
    <>
      <JsonLd data={menuJsonLd(menu)} />
      <h1 className="text-[30px] md:text-[34px]">Moinmoin the Ibadan way</h1>
      <p className="mt-1 text-[15px] text-ink-2 md:text-base">One wrap of moinmoin with your choice of filling.</p>
    </>
  );
}

/** The item list. Static HTML lists every item (good for crawlers); `canOrder` toggles ordering. */
export function MenuItems({ menu, canOrder }: { menu: MenuItem[]; canOrder: boolean }) {
  const featured = menu.find((m) => m.isFeatured);
  const rest = menu.filter((m) => m !== featured);
  return (
    <>
      {featured && (
        <div className="mt-4">
          <FeaturedCard item={featured} canOrder={canOrder} />
        </div>
      )}
      <ul className="md:grid md:grid-cols-2 md:gap-x-10">
        {rest.map((item) => (
          <MenuRow key={item.id} item={item} canOrder={canOrder} />
        ))}
      </ul>
    </>
  );
}

/** Reads the clock (open/closed), so it streams inside <Suspense>. */
async function MenuItemsNow({ menu, settings }: { menu: MenuItem[]; settings: StoreSettings }) {
  const { state, copy } = await getStoreNow(settings);
  return (
    <>
      <MenuItems menu={menu} canOrder={state.isOpen} />
      <CartDock menu={menu} isOpen={state.isOpen} closedMessage={copy.closed ?? ''} />
    </>
  );
}

export default async function MenuPage() {
  const [menu, settings] = await Promise.all([getMenu(), getStoreSettings()]);
  return (
    <SiteShell settings={settings}>
      <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 md:px-10">
        <MenuContent menu={menu} />
        <Suspense fallback={<MenuItems menu={menu} canOrder={false} />}>
          <MenuItemsNow menu={menu} settings={settings} />
        </Suspense>
      </div>
    </SiteShell>
  );
}
