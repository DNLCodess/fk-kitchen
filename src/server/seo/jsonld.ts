import { BUSINESS, absoluteUrl } from '@/lib/site';
import { seoDescription } from '@/server/catalog/seo';
import type { MenuItem, StoreSettings } from '@/server/catalog/types';
import type { Post } from '@/server/blog/posts';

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

/** The item node without `@context`, for nesting inside the menu. */
function menuItemNode(item: MenuItem): Record<string, unknown> {
  return {
    '@type': 'MenuItem',
    name: `${item.name} moinmoin`,
    description: seoDescription(item),
    url: absoluteUrl(`/menu/${item.slug}`),
    image: item.imagePath ?? absoluteUrl('/opengraph-image'),
    offers: {
      '@type': 'Offer',
      price: (item.priceKobo / 100).toFixed(2),
      priceCurrency: 'NGN',
      availability: item.isAvailable ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut',
    },
  };
}

/** A single menu item, for the item page (FR-39). */
export function menuItemJsonLd(item: MenuItem): Record<string, unknown> {
  return { '@context': 'https://schema.org', ...menuItemNode(item) };
}

/** The whole menu as one section of items (FR-39). */
export function menuJsonLd(items: MenuItem[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Menu',
    name: `${BUSINESS.name} menu`,
    hasMenuSection: [
      {
        '@type': 'MenuSection',
        name: 'Moinmoin',
        hasMenuItem: items.map(menuItemNode),
      },
    ],
  };
}

/** The blog index as a `Blog` with each article (FR-39). */
export function blogJsonLd(posts: Post[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: `${BUSINESS.name} journal`,
    url: absoluteUrl('/blog'),
    blogPost: posts.map((post) => ({
      '@type': 'BlogPosting',
      headline: post.title,
      description: post.description,
      datePublished: post.date,
      url: absoluteUrl(`/blog/${post.slug}`),
    })),
  };
}

/** A single blog article (FR-39). */
export function articleJsonLd(post: Post): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    author: { '@type': 'Organization', name: BUSINESS.name },
    publisher: { '@type': 'Organization', name: BUSINESS.name },
    mainEntityOfPage: absoluteUrl(`/blog/${post.slug}`),
    image: absoluteUrl('/opengraph-image'),
  };
}

/** FAQ rich-result structured data (FR-39). */
export function faqJsonLd(faq: { q: string; a: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((entry) => ({
      '@type': 'Question',
      name: entry.q,
      acceptedAnswer: { '@type': 'Answer', text: entry.a },
    })),
  };
}

/** An ordered breadcrumb trail with absolute URLs (FR-39). */
export function breadcrumbJsonLd(trail: { name: string; path: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((crumb, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}
