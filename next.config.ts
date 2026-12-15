import type { NextConfig } from "next";
import createMDX from "@next/mdx";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Blog articles are .mdx; routes stay .tsx. (Articles live in src/content/blog, not app/.)
  pageExtensions: ["ts", "tsx", "js", "jsx", "md", "mdx"],
  // Menu photos (up to 4 MB, plus multipart overhead) are uploaded through a server action;
  // the default limit is 1 MB, which most phone photos exceed.
  experimental: { serverActions: { bodySizeLimit: '5mb' } },
  // Menu photos are uploaded by the owner to Supabase Storage (public bucket menu-photos).
  images: supabaseUrl ? { remotePatterns: [new URL(`${supabaseUrl}/storage/v1/object/public/menu-photos/**`)] } : undefined,
  partialPrefetching: true,
  // Changed menu/blog slugs are rare (slugs are preserved on rename), so this starts empty.
  // To 301 an old URL, add e.g. { source: '/menu/old-slug', destination: '/menu/new-slug', permanent: true }.
  async redirects() {
    return [];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// Strip YAML frontmatter from the rendered MDX (the loader reads it separately).
// String plugin names are required so Turbopack can run them.
const withMDX = createMDX({
  options: { remarkPlugins: [["remark-frontmatter", "yaml"]] },
});

export default withMDX(nextConfig);
