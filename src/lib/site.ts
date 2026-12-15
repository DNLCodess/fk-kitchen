import 'server-only';
import { serverEnv } from '@/lib/env';

/** Fixed brand identity, used in metadata, JSON-LD and OG images (spec §2b, FR-39). */
export const BUSINESS: {
  name: string;
  tagline: string;
  cuisine: string;
  priceRange: string;
  twitter?: string;
} = {
  name: 'FK Kitchen',
  tagline: 'Moinmoin Alakowe',
  cuisine: 'Nigerian',
  priceRange: '₦₦',
};

/**
 * An absolute URL under the configured site origin, for canonicals, OG/JSON-LD
 * URLs and the sitemap. `serverEnv().siteUrl` is already stripped of trailing
 * slashes, so the root path returns the bare origin.
 */
export function absoluteUrl(path: string): string {
  const base = serverEnv().siteUrl;
  if (!path || path === '/') return base;
  const rel = path.startsWith('/') ? path : `/${path}`;
  return `${base}${rel}`;
}
