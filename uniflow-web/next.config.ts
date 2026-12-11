import type { NextConfig } from "next";

// NEXT_PUBLIC_* values are inlined into the client bundle at build time. A
// production build made without them ships an app that cannot reach Supabase,
// so fail here with an actionable message instead of producing a green build
// that is broken at runtime.
if (process.env.NODE_ENV === "production") {
  const requiredPublic = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  ];
  const missingPublic = requiredPublic.filter((key) => !process.env[key]);

  if (missingPublic.length > 0) {
    throw new Error(
      `Missing required build-time environment variables: ${missingPublic.join(
        ", "
      )}. Set them in the environment that runs the build (for Vercel, in Project Settings > Environment Variables, Production scope), then rebuild.`
    );
  }
}

const nextConfig: NextConfig = {
  // Image optimization: support Supabase Storage public URLs + common CDNs
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
      {
        protocol: "https",
        hostname: "*.supabase.in",
      },
    ],
    formats: ["image/avif", "image/webp"],
  },

  // Reduce header noise and enable some caching
  poweredByHeader: false,

  // Helpful headers for perf + security on static assets
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default nextConfig;