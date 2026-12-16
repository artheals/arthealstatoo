import StudioClient from "./StudioClient";
import { getCachedSiteSettings } from "@/lib/supabase/server-queries";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function StudioPage() {
  const settings = await getCachedSiteSettings();
  return <StudioClient settings={settings} />;
}
