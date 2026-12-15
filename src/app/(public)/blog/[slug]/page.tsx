import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { JsonLd } from '@/components/seo/json-ld';
import { SiteShell } from '@/components/site/site-shell';
import { getAllPosts, getPost } from '@/server/blog/posts';
import { getStoreSettings } from '@/server/catalog/menu';
import { articleJsonLd, breadcrumbJsonLd } from '@/server/seo/jsonld';

export function generateStaticParams() {
  return getAllPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata(props: PageProps<'/blog/[slug]'>): Promise<Metadata> {
  const { slug } = await props.params;
  const post = getPost(slug);
  if (!post) return {};
  const canonical = `/blog/${slug}`;
  return {
    title: post.title,
    description: post.description,
    alternates: { canonical },
    openGraph: {
      type: 'article',
      title: post.title,
      description: post.description,
      url: canonical,
      images: [`${canonical}/opengraph-image`],
    },
    twitter: { card: 'summary_large_image', title: post.title, description: post.description },
  };
}

export default async function BlogPostPage(props: PageProps<'/blog/[slug]'>) {
  const { slug } = await props.params;
  const post = getPost(slug);
  if (!post) notFound();
  const settings = await getStoreSettings();
  const { default: Body } = await import(`@/content/blog/${slug}.mdx`);
  return (
    <SiteShell settings={settings}>
      <article className="mx-auto w-full max-w-2xl px-4 pt-6 pb-24 md:px-10">
        <JsonLd
          data={[
            articleJsonLd(post),
            breadcrumbJsonLd([
              { name: 'Home', path: '/' },
              { name: 'Journal', path: '/blog' },
              { name: post.title, path: `/blog/${slug}` },
            ]),
          ]}
        />
        <h1 className="text-[30px] md:text-[36px]">{post.title}</h1>
        <p className="mt-1 text-[13px] text-ink-3">{post.date}</p>
        <Body />
      </article>
    </SiteShell>
  );
}
