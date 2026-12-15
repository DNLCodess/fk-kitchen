import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/site';
import { getAllPosts, type Post } from '@/server/blog/posts';
import { getMenu } from '@/server/catalog/menu';
import type { MenuItem } from '@/server/catalog/types';

// Indexable pages (FR-40). /checkout, /track* and /admin* are deliberately absent.
const STATIC_PATHS = ['/', '/menu', '/about', '/delivery', '/faq', '/contact', '/blog'];

export function buildSitemap(items: MenuItem[], posts: Post[]): MetadataRoute.Sitemap {
  return [
    ...STATIC_PATHS.map((path) => ({ url: absoluteUrl(path) })),
    ...items.map((item) => ({ url: absoluteUrl(`/menu/${item.slug}`) })),
    ...posts.map((post) => ({ url: absoluteUrl(`/blog/${post.slug}`), lastModified: post.date })),
  ];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const items = await getMenu();
  return buildSitemap(items, getAllPosts());
}
