import { CartDock } from '@/components/cart/cart-dock';
import { Hero } from '@/components/home/hero';
import { FeaturedCard } from '@/components/menu/featured-card';
import { MenuRow } from '@/components/menu/menu-row';
import { SiteFooter } from '@/components/site/site-footer';
import { getMenu, getStoreSettings } from '@/server/catalog/menu';
import { getStoreNow } from '@/server/store/now';
import { Suspense } from 'react';
import { HomeSkeleton } from '@/components/home/home-skeleton';
import { JsonLd } from '@/components/seo/json-ld';
import { restaurantJsonLd } from '@/server/seo/jsonld';
import { BUSINESS } from '@/lib/site';
import { formatNaira } from '@/lib/money';

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  const [menu, settings] = await Promise.all([getMenu(), getStoreSettings()]);
  const { state, copy } = await getStoreNow(settings);
  const featured = menu.find((m) => m.isFeatured);
  const rest = menu.filter((m) => m !== featured);
  const prices = menu.map((m) => m.priceKobo);
  const priceRange = prices.length
    ? `${formatNaira(Math.min(...prices))}–${formatNaira(Math.max(...prices))}`
    : BUSINESS.priceRange;

  return (
    <>
      <JsonLd data={restaurantJsonLd(settings, { priceRange })} />
      <Hero
        status={copy.status}
        isOpen={state.isOpen}
        closedLine={copy.closed}
        kitchenAddress={settings.kitchenAddress}
        prepMinutes={settings.prepBufferMin}
        heroImage={null}
        deliveryEnabled={settings.deliveryEnabled}
        ownerMessage={settings.closedMessage}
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
