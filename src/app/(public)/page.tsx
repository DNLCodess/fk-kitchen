import { CartDock } from '@/components/cart/cart-dock';
import { Hero } from '@/components/home/hero';
import { FeaturedCard } from '@/components/menu/featured-card';
import { MenuRow } from '@/components/menu/menu-row';
import { SiteFooter } from '@/components/site/site-footer';
import { storeCopy } from '@/lib/store-copy';
import { getMenu, getStoreSettings } from '@/server/catalog/menu';
import { getStoreState } from '@/server/store/hours';

export const revalidate = 60;

export default async function HomePage() {
  const [menu, settings] = await Promise.all([getMenu(), getStoreSettings()]);
  const now = new Date();
  const state = getStoreState(now, settings);
  const copy = storeCopy(state, now, settings.openTime, settings.closeTime);
  const featured = menu.find((m) => m.isFeatured);
  const rest = menu.filter((m) => m !== featured);

  return (
    <>
      <Hero
        status={copy.status}
        isOpen={state.isOpen}
        closedLine={copy.closed}
        kitchenAddress={settings.kitchenAddress}
        prepMinutes={settings.prepBufferMin}
        heroImage={null}
      />
      <main id="menu" className="mx-auto w-full max-w-6xl pb-28">
        <div className="px-4 pt-6 md:px-10">
          <h2 className="text-2xl md:text-[34px]">Menu</h2>
          <p className="mt-1 text-[13.5px] text-ink-2 md:text-base">
            {state.isOpen ? 'One wrap of moinmoin with your choice of filling.' : `Browse now. ${copy.closed}.`}
          </p>
        </div>
        {featured && (
          <div className="md:px-6">
            <FeaturedCard item={featured} canOrder={state.isOpen} />
          </div>
        )}
        <ul className="md:grid md:grid-cols-2 md:gap-x-10 md:px-6">
          {rest.map((item) => (
            <MenuRow key={item.id} item={item} canOrder={state.isOpen} />
          ))}
        </ul>
      </main>
      <SiteFooter address={settings.kitchenAddress} phone={settings.kitchenPhone} openTime={settings.openTime} closeTime={settings.closeTime} />
      <CartDock menu={menu} isOpen={state.isOpen} closedMessage={copy.closed ?? ''} />
    </>
  );
}
