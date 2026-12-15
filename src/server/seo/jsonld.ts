import { BUSINESS, absoluteUrl } from '@/lib/site';
import type { StoreSettings } from '@/server/catalog/types';

const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/**
 * `Restaurant`/`LocalBusiness` structured data for the home page (FR-39, §2b).
 * The NAP, hours and geo all come from store settings so they stay identical to
 * the footer and the contact page. `geo` is omitted entirely when the kitchen
 * pin is unset — never emitted as null.
 */
export function restaurantJsonLd(settings: StoreSettings, opts?: { priceRange?: string }): Record<string, unknown> {
  const out: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': ['Restaurant', 'LocalBusiness'],
    name: BUSINESS.name,
    url: absoluteUrl('/'),
    telephone: settings.kitchenPhone,
    servesCuisine: BUSINESS.cuisine,
    priceRange: opts?.priceRange ?? BUSINESS.priceRange,
    hasMenu: absoluteUrl('/menu'),
    address: {
      '@type': 'PostalAddress',
      streetAddress: settings.kitchenAddress,
      addressLocality: 'Ibadan',
      addressRegion: 'Oyo',
      addressCountry: 'NG',
    },
    openingHoursSpecification: {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ALL_DAYS,
      opens: settings.openTime,
      closes: settings.closeTime,
    },
  };
  if (settings.kitchenLat != null && settings.kitchenLng != null) {
    out.geo = { '@type': 'GeoCoordinates', latitude: settings.kitchenLat, longitude: settings.kitchenLng };
  }
  return out;
}
