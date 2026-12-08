import type { NextConfig } from "next";

/** Browser auth fails on custom domains that return ACAO * with credentials — proxy same-origin. */
function getSupabaseUpstreamBase(): string {
  const raw =
    process.env.SUPABASE_INTERNAL_URL?.trim() ||
    process.env.SUPABASE_UPSTREAM_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    "";
  const base = raw.replace(/\/$/, "");
  // Docker Flame9: proxy browser /supabase → Kong, not public HTTPS loop.
  if (base.includes("falconswift.online") && base.includes("/supabase")) {
    return (process.env.SUPABASE_UPSTREAM_URL || "http://kong:8000").replace(/\/$/, "");
  }
  return base;
}

const nextConfig: any = {
  output: process.env.NEXT_STANDALONE === "false" ? undefined : "standalone",
  serverExternalPackages: ["better-sqlite3"],
  allowedDevOrigins: [
    '192.168.1.12', 
    '192.168.1.12:3000', 
    '192.168.137.1', 
    '192.168.137.1:3000', 
    '192.168.1.9', 
    '192.168.1.9:3000',
    '192.168.100.75',
    '192.168.100.75:3000',
    '10.76.72.55',
    '10.76.72.55:3000',
    'localhost:3000'
  ],
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      'framer-motion',
      '@supabase/supabase-js',
      'date-fns',
      'sonner',
    ],
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  async rewrites() {
    const upstream = getSupabaseUpstreamBase();
    if (!upstream) return [];
    return [
      {
        source: "/supabase/:path*",
        destination: `${upstream}/:path*`,
      },
    ];
  },
  async headers() {
  const noStore = [{ key: "Cache-Control", value: "no-store, must-revalidate" }];
    return [
      { source: "/login", headers: noStore },
      { source: "/dashboard", headers: noStore },
      { source: "/dashboard/:path*", headers: noStore },
    ];
  },
};

export default nextConfig;
