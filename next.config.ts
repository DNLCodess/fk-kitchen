import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Menu photos (up to 4 MB, plus multipart overhead) are uploaded through a server action;
  // the default limit is 1 MB, which most phone photos exceed.
  experimental: { serverActions: { bodySizeLimit: '5mb' } },
  // Menu photos are uploaded by the owner to Supabase Storage (public bucket menu-photos).
  images: supabaseUrl ? { remotePatterns: [new URL(`${supabaseUrl}/storage/v1/object/public/menu-photos/**`)] } : undefined,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
