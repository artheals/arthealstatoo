import { supabaseAdmin } from "@/lib/supabase/admin";

const MANAGED_BUCKETS = new Set([
  "artworks",
  "avatars",
  "reference-images",
  "site-assets",
]);

/**
 * Deletes an old uploaded image from Supabase Storage if (and only if) the URL
 * points to a managed bucket on this project's Supabase Storage host.
 * Bundled `/images/...` defaults and external URLs are safely ignored.
 */
export async function deleteSupabaseStorageUrl(
  url: string | null | undefined
): Promise<void> {
  if (!url || typeof url !== "string") return;

  const trimmed = url.trim();
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) return;

  const supabaseBase = (process.env.NEXT_PUBLIC_SUPABASE_URL || "")
    .trim()
    .replace(/\/$/, "");
  if (!supabaseBase) return;

  const prefix = `${supabaseBase}/storage/v1/object/public/`;
  if (!trimmed.startsWith(prefix)) return;

  const remainder = trimmed.slice(prefix.length).split("?")[0];
  const slashIdx = remainder.indexOf("/");
  if (slashIdx <= 0) return;

  const bucket = remainder.slice(0, slashIdx);
  const objectPath = decodeURIComponent(remainder.slice(slashIdx + 1));

  if (!MANAGED_BUCKETS.has(bucket) || !objectPath) return;

  try {
    await supabaseAdmin.storage.from(bucket).remove([objectPath]);
  } catch (err) {
    console.warn(`[storage-cleanup] Could not remove ${bucket}/${objectPath}:`, err);
  }
}
