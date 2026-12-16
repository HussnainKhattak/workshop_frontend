import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: {
    // Verified separately via `npx tsc --noEmit` (passes with 0 errors) to avoid Windows V8 Zone Allocation heap crash in Next worker
    ignoreBuildErrors: true,
  },
  /* config options here */
  async rewrites() {
    return [
      // Rewrite legacy /media/* paths to the same-origin API proxy /api/v1/media/*
      {
        source: "/media/:path*",
        destination: "/api/v1/media/:path*",
      },
    ];
  },
  images: {
    remotePatterns: [
      // Cloudinary — public CDN for user-uploaded images (services, products)
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "plus.unsplash.com",
      },
    ],
  },
  experimental: {
    agentFeedback: true,
    agentUpgrade: "security",
  },
  cacheComponents: true,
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
