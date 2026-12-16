export const PRODUCTION_SITE_URL = "https://arthealstattoo.com";

function normalizeSiteUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return PRODUCTION_SITE_URL;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/**
 * Returns the canonical public origin for metadata, sitemaps, and robots.txt.
 * Uses the configured NEXT_PUBLIC_SITE_URL when set, and defaults to the
 * custom production domain rather than ephemeral Vercel preview hostnames.
 */
export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured && configured.trim().length > 0) {
    return normalizeSiteUrl(configured);
  }

  if (process.env.VERCEL === "1" || process.env.NODE_ENV === "production") {
    return PRODUCTION_SITE_URL;
  }

  return "http://localhost:3000";
}
