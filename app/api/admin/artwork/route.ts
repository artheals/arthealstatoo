import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/requireStaff";
import { validateImageFile } from "@/lib/upload";
import { deleteSupabaseStorageUrl } from "@/lib/storage-cleanup";
import {
  DEFAULT_SELECTED_WORKS_LIMIT,
  SELECTED_WORKS_LIMIT_OPTIONS,
  isSelectedWorksLimitOption,
  normalizeSelectedWorksLimit,
} from "@/lib/selected-works";
import type { Database } from "@/types/supabase";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getSelectedWorksLimit(): Promise<number> {
  try {
    const { data, error } = await supabaseAdmin
      .from("site_settings")
      .select("selected_works_limit")
      .limit(1)
      .maybeSingle();

    if (error || !data) return DEFAULT_SELECTED_WORKS_LIMIT;
    return normalizeSelectedWorksLimit(data.selected_works_limit);
  } catch {
    return DEFAULT_SELECTED_WORKS_LIMIT;
  }
}

async function countFeaturedArtworks(excludeId?: string): Promise<number> {
  let query = supabaseAdmin
    .from("artworks")
    .select("id", { count: "exact", head: true })
    .eq("featured", true);
  if (excludeId) {
    query = query.neq("id", excludeId);
  }
  const { count } = await query;
  return count ?? 0;
}

async function resolveCategoryId(style: string): Promise<string | null> {
  if (!style) return null;
  const { data: cat } = await supabaseAdmin
    .from("categories")
    .select("id")
    .ilike("title", style)
    .limit(1)
    .maybeSingle();
  return cat?.id ?? null;
}

export async function POST(req: Request) {
  const auth = await requireStaff(["admin", "manager"]);
  if (!auth.ok) return auth.response;

  try {
    const formData = await req.formData();
    const action = ((formData.get("action") as string) || "").trim();

    if (action === "delete") {
      const id = ((formData.get("id") as string) || "").trim();
      if (!id) return NextResponse.json({ error: "Missing ID" }, { status: 400 });

      const { data: existing } = await supabaseAdmin
        .from("artworks")
        .select("image_url")
        .eq("id", id)
        .maybeSingle();

      const { error } = await supabaseAdmin.from("artworks").delete().eq("id", id);
      if (error) throw new Error(error.message);

      if (existing?.image_url) {
        await deleteSupabaseStorageUrl(existing.image_url);
      }

      revalidatePath("/gallery");
      revalidatePath("/");
      return NextResponse.json({ success: true });
    }

    if (action === "set_featured_limit") {
      const rawLimit = Number(formData.get("limit"));
      if (!Number.isInteger(rawLimit) || !isSelectedWorksLimitOption(rawLimit)) {
        return NextResponse.json(
          {
            error: `Selected Works limit must be one of: ${SELECTED_WORKS_LIMIT_OPTIONS.join(", ")}.`,
          },
          { status: 400 }
        );
      }

      const { data: existing } = await supabaseAdmin
        .from("site_settings")
        .select("id")
        .limit(1)
        .maybeSingle();

      const mutation = existing
        ? await supabaseAdmin
            .from("site_settings")
            .update({
              selected_works_limit: rawLimit,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existing.id)
        : await supabaseAdmin.from("site_settings").insert({
            selected_works_limit: rawLimit,
            updated_at: new Date().toISOString(),
          });

      if (mutation.error) {
        const msg = mutation.error.message || "";
        if (msg.includes("selected_works_limit") || mutation.error.code === "42703") {
          return NextResponse.json(
            {
              error:
                "Database migration required: add the selected_works_limit column to site_settings in Supabase SQL Editor first.",
            },
            { status: 400 }
          );
        }
        throw new Error(msg);
      }

      revalidatePath("/");
      revalidatePath("/gallery");
      return NextResponse.json({ success: true, limit: rawLimit });
    }

    if (action === "toggle_featured") {
      const id = ((formData.get("id") as string) || "").trim();
      const featured = formData.get("featured") === "true";
      if (!id) return NextResponse.json({ error: "Missing ID" }, { status: 400 });

      if (featured) {
        const [currentCount, maxFeatured] = await Promise.all([
          countFeaturedArtworks(id),
          getSelectedWorksLimit(),
        ]);
        if (currentCount >= maxFeatured) {
          return NextResponse.json(
            {
              error: `All ${maxFeatured} Homepage featured slots are filled — increase the Homepage limit or unstar one piece first.`,
            },
            { status: 400 }
          );
        }
      }

      const { error } = await supabaseAdmin
        .from("artworks")
        .update({ featured })
        .eq("id", id);
      if (error) throw new Error(error.message);

      revalidatePath("/gallery");
      revalidatePath("/");
      return NextResponse.json({ success: true, id, featured });
    }

    const title = ((formData.get("title") as string) || "").trim();
    const style = ((formData.get("style") as string) || "").trim();
    const featured = formData.get("featured") === "true";
    const description = ((formData.get("description") as string) || "").trim();
    const rawArtistId = ((formData.get("artistId") as string) || "").trim();
    const artistId = rawArtistId && UUID_REGEX.test(rawArtistId) ? rawArtistId : null;
    const file = formData.get("image") as File | null;

    if (!title) {
      return NextResponse.json({ error: "Artwork title is required" }, { status: 400 });
    }

    let uploadedUrl: string | undefined;

    if (file && file.size > 0) {
      const validated = await validateImageFile(file);
      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      const fileName = `artwork-${Date.now()}-${Math.random()
        .toString(36)
        .substring(2, 7)}.${validated.data.extension}`;

      const { error: uploadError } = await supabaseAdmin.storage
        .from("artworks")
        .upload(fileName, validated.data.buffer, {
          contentType: validated.data.contentType,
          upsert: true,
        });

      if (uploadError) {
        return NextResponse.json(
          { error: `Artwork upload failed: ${uploadError.message}` },
          { status: 500 }
        );
      }

      const { data: urlData } = supabaseAdmin.storage
        .from("artworks")
        .getPublicUrl(fileName);
      uploadedUrl = urlData.publicUrl;
    }

    const categoryId = await resolveCategoryId(style);
    const slug =
      title
        .toLowerCase()
        .replace(/[^\w\s-]/g, "")
        .replace(/\s+/g, "-") || `artwork-${Date.now().toString(36)}`;

    if (action === "update") {
      const id = ((formData.get("id") as string) || "").trim();
      if (!id) return NextResponse.json({ error: "Missing artwork ID" }, { status: 400 });

      if (featured) {
        const [currentCount, maxFeatured] = await Promise.all([
          countFeaturedArtworks(id),
          getSelectedWorksLimit(),
        ]);
        if (currentCount >= maxFeatured) {
          return NextResponse.json(
            {
              error: `All ${maxFeatured} Homepage featured slots are filled — increase the Homepage limit or unstar one piece first.`,
            },
            { status: 400 }
          );
        }
      }

      const { data: existing } = await supabaseAdmin
        .from("artworks")
        .select("image_url")
        .eq("id", id)
        .maybeSingle();

      const updateRecord: Database["public"]["Tables"]["artworks"]["Update"] = {
        title,
        slug,
        style: style || null,
        category_id: categoryId,
        artist_id: artistId,
        featured,
        description,
        ...(uploadedUrl ? { image_url: uploadedUrl } : {}),
      };

      const { error } = await supabaseAdmin
        .from("artworks")
        .update(updateRecord)
        .eq("id", id);
      if (error) throw new Error(error.message);

      if (uploadedUrl && existing?.image_url && existing.image_url !== uploadedUrl) {
        await deleteSupabaseStorageUrl(existing.image_url);
      }

      revalidatePath("/gallery");
      revalidatePath("/");
      return NextResponse.json({ success: true, id });
    }

    if (!uploadedUrl) {
      return NextResponse.json(
        { error: "Please attach a tattoo photograph before publishing." },
        { status: 400 }
      );
    }

    if (featured) {
      const [currentCount, maxFeatured] = await Promise.all([
        countFeaturedArtworks(),
        getSelectedWorksLimit(),
      ]);
      if (currentCount >= maxFeatured) {
        return NextResponse.json(
          {
            error: `All ${maxFeatured} Homepage featured slots are filled — increase the Homepage limit or unstar one piece first.`,
          },
          { status: 400 }
        );
      }
    }

    const imageUrl = uploadedUrl;

    const { data: created, error } = await supabaseAdmin
      .from("artworks")
      .insert({
        title,
        slug,
        style: style || null,
        category_id: categoryId,
        artist_id: artistId,
        image_url: imageUrl,
        featured,
        description,
      })
      .select("id")
      .single();

    if (error || !created) {
      throw new Error(error?.message || "Failed to save artwork");
    }

    revalidatePath("/gallery");
    revalidatePath("/");
    return NextResponse.json({ success: true, id: created.id });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to process artwork";
    console.error("Error creating/updating/deleting artwork:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
