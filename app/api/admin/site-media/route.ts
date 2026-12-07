import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireStaff } from "@/lib/auth/requireStaff";
import { validateImageFile } from "@/lib/upload";
import { deleteSupabaseStorageUrl } from "@/lib/storage-cleanup";
import type { Database } from "@/types/supabase";

export type SiteMediaSlotKey =
  | "hero"
  | "editorial"
  | "studioHome"
  | "studioInterior"
  | "studioWorkstation";

type SiteMediaColumn =
  | "hero_image_url"
  | "editorial_image_url"
  | "studio_image_url"
  | "studio_page_interior_image_url"
  | "studio_page_workstation_image_url";

const SLOT_CONFIG: Record<
  SiteMediaSlotKey,
  { column: SiteMediaColumn; defaultUrl: string }
> = {
  hero: {
    column: "hero_image_url",
    defaultUrl: "/images/hero/stupa.jpg",
  },
  editorial: {
    column: "editorial_image_url",
    defaultUrl: "/images/healing-projects-editorial.png",
  },
  studioHome: {
    column: "studio_image_url",
    defaultUrl: "/images/studio/sanctuary-architectural.png",
  },
  studioInterior: {
    column: "studio_page_interior_image_url",
    defaultUrl: "/images/hero.png",
  },
  studioWorkstation: {
    column: "studio_page_workstation_image_url",
    defaultUrl: "/images/studio/sanctuary-architectural.png",
  },
};

function isValidSlot(slot: string): slot is SiteMediaSlotKey {
  return Object.prototype.hasOwnProperty.call(SLOT_CONFIG, slot);
}

export async function POST(req: Request) {
  const auth = await requireStaff(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const formData = await req.formData();
    const action = ((formData.get("action") as string) || "upload").trim();
    const rawSlot = ((formData.get("slot") as string) || "").trim();

    if (!isValidSlot(rawSlot)) {
      return NextResponse.json(
        { error: "Invalid site media slot specified." },
        { status: 400 }
      );
    }

    const { column, defaultUrl } = SLOT_CONFIG[rawSlot];

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from("site_settings")
      .select(
        "id, hero_image_url, editorial_image_url, studio_image_url, studio_page_interior_image_url, studio_page_workstation_image_url"
      )
      .limit(1)
      .maybeSingle();

    if (fetchErr) {
      throw new Error(fetchErr.message);
    }

    const previousUrl = existing ? existing[column] : null;
    let nextUrl = defaultUrl;

    if (action === "upload") {
      const file = formData.get("image") as File | null;
      if (!file || file.size === 0) {
        return NextResponse.json(
          { error: "Please select an image file to upload." },
          { status: 400 }
        );
      }

      const validated = await validateImageFile(file);
      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }

      const fileName = `site-${rawSlot}-${Date.now()}-${Math.random()
        .toString(36)
        .substring(2, 7)}.${validated.data.extension}`;

      const { error: uploadError } = await supabaseAdmin.storage
        .from("site-assets")
        .upload(fileName, validated.data.buffer, {
          contentType: validated.data.contentType,
          upsert: true,
        });

      if (uploadError) {
        return NextResponse.json(
          { error: `Image upload failed: ${uploadError.message}` },
          { status: 500 }
        );
      }

      const { data: urlData } = supabaseAdmin.storage
        .from("site-assets")
        .getPublicUrl(fileName);
      nextUrl = urlData.publicUrl;
    } else if (action !== "reset") {
      return NextResponse.json(
        { error: "Unsupported site media action." },
        { status: 400 }
      );
    }

    const updatePayload: Database["public"]["Tables"]["site_settings"]["Insert"] = {
      updated_at: new Date().toISOString(),
    };
    updatePayload[column] = nextUrl;

    if (existing) {
      const { error: updateErr } = await supabaseAdmin
        .from("site_settings")
        .update(updatePayload)
        .eq("id", existing.id);
      if (updateErr) throw new Error(updateErr.message);
    } else {
      const { error: insertErr } = await supabaseAdmin
        .from("site_settings")
        .insert(updatePayload);
      if (insertErr) throw new Error(insertErr.message);
    }

    // Clean up replaced custom Storage asset (never deletes bundled /images/... defaults)
    if (previousUrl && previousUrl !== nextUrl) {
      await deleteSupabaseStorageUrl(previousUrl);
    }

    revalidatePath("/");
    revalidatePath("/studio");

    return NextResponse.json({
      success: true,
      slot: rawSlot,
      url: nextUrl,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update site visual";
    console.error("Error in /api/admin/site-media:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
