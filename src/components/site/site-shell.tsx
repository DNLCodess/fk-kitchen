import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/site/site-header';
import { SiteFooter } from '@/components/site/site-footer';
import type { StoreSettings } from '@/server/catalog/types';

/**
 * Chrome shared by every marketing page (home + content pages + blog): the
 * header, a single `<main>` landmark, and the NAP footer. Checkout and tracking
 * keep their own minimal chrome and are not wrapped in this.
 */
export function SiteShell({ settings, children }: { settings: StoreSettings; children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter
        address={settings.kitchenAddress}
        phone={settings.kitchenPhone}
        openTime={settings.openTime}
        closeTime={settings.closeTime}
      />
    </>
  );
}
