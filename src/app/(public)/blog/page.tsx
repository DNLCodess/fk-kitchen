import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd } from '@/components/seo/json-ld';
import { SiteShell } from '@/components/site/site-shell';
import { getStoreSettings } from '@/server/catalog/menu';
import { getAllPosts } from '@/server/blog/posts';
import { blogJsonLd } from '@/server/seo/jsonld';

export const metadata: Metadata = {
  title: 'Moinmoin journal',
  description:
    'Stories and guides about moinmoin (moi moi) in Ibadan from FK Kitchen — how it is made, how to eat it, and more.',
  alternates: { canonical: '/blog' },
  openGraph: { title: 'Moinmoin journal | FK Kitchen', url: '/blog' },
};

export default async function BlogIndexPage() {
  const settings = await getStoreSettings();
  const posts = getAllPosts();
  return (
    <SiteShell settings={settings}>
      <div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-24 md:px-10">
        <JsonLd data={blogJsonLd(posts)} />
        <h1 className="text-[30px] md:text-[36px]">From the kitchen</h1>
        <ul className="mt-5 divide-y divide-line border-t border-line">
          {posts.map((post) => (
            <li key={post.slug} className="py-4">
              <Link href={`/blog/${post.slug}`} className="block">
                <h2 className="text-xl font-extrabold">{post.title}</h2>
                <p className="mt-1 text-[15px] text-ink-2">{post.description}</p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </SiteShell>
  );
}
