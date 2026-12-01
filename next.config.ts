import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

const nextConfig: NextConfig = {
  cacheComponents: true,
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
