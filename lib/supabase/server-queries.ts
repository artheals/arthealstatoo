import { cache } from "react";
import { getSiteSettings } from "./queries";

/**
 * Request-scoped deduplicated site settings lookup for Server Components.
 * Prevents duplicate Supabase queries when RootLayout and a page both read settings.
 */
export const getCachedSiteSettings = cache(async () => getSiteSettings());
