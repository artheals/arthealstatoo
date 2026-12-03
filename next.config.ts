import type { NextConfig } from "next";

const supabaseRemotePatterns: NonNullable<NextConfig["images"]>["remotePatterns"] = [
  {
    protocol: "https",
    hostname: "images.unsplash.com",
  },
  {
    protocol: "https",
    hostname: "googleusercontent.com",
  },
  {
    protocol: "https",
    hostname: "*.supabase.co",
    pathname: "/storage/v1/object/public/**",
  },
];

// Also allow custom Supabase domain if configured via NEXT_PUBLIC_SUPABASE_URL
const configuredSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (configuredSupabaseUrl) {
  try {
    const parsed = new URL(configuredSupabaseUrl);
    const protocol = parsed.protocol === "http:" ? "http" : "https";
    if (!parsed.hostname.endsWith(".supabase.co")) {
      supabaseRemotePatterns.push({
        protocol,
        hostname: parsed.hostname,
        pathname: "/storage/v1/object/public/**",
      });
    }
  } catch {
    // Ignore malformed env var during static inspection
  }
}

const nextConfig: NextConfig = {
  images: {
    remotePatterns: supabaseRemotePatterns,
  },
};

export default nextConfig;
