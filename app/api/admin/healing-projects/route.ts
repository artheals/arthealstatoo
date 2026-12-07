import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/requireStaff";
import { validateImageFile } from "@/lib/upload";
import { deleteSupabaseStorageUrl } from "@/lib/storage-cleanup";
import { plainTextToHealingContent } from "@/lib/healing-content";
import type { Database } from "@/types/supabase";

export async function POST(req: Request) {
  const auth = await requireStaff(["admin", "manager"]);
  if (!auth.ok) return auth.response;

  try {
    const formData = await req.formData();
    const action = ((formData.get("action") as string) || "").trim();

    if (action === "delete") {
      const id = ((formData.get("id") as string) || "").trim();
      if (!id) {
        return NextResponse.json({ error: "Missing ID" }, { status: 400 });
      }
      const { data: existing } = await supabaseAdmin
        .from("healing_projects")
        .select("cover_image_url")
        .eq("id", id)
        .maybeSingle();

      const { error } = await supabaseAdmin
        .from("healing_projects")
        .delete()
        .eq("id", id);
      if (error) throw new Error(error.message);

      if (existing?.cover_image_url) {
        await deleteSupabaseStorageUrl(existing.cover_image_url);
      }

      revalidatePath("/healing-projects");
      revalidatePath("/");
      return NextResponse.json({ success: true, message: "Healing project deleted." });
    }

    const title = ((formData.get("title") as string) || "").trim();
    const subtitle = ((formData.get("subtitle") as string) || "").trim();
    const excerpt = ((formData.get("excerpt") as string) || "").trim();
    const rawContent = ((formData.get("content") as string) || "").trim();
    const contentPayload = plainTextToHealingContent(rawContent);
    const file = formData.get("coverImage") as File | null;
    const publishedAt =
      ((formData.get("publishedAt") as string) || "").trim() || new Date().toISOString();

    if (!title || !subtitle || !excerpt) {
      return NextResponse.json(
        { error: "Title, subtitle/metadata, and excerpt are required." },
        { status: 400 }
      );
    }

    let coverImageUrl: string | undefined;

    if (file && file.size > 0) {
      const validated = await validateImageFile(file);
      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      const fileName = `healing-${Date.now()}-${Math.random().toString(36).substring(2, 7)}.${validated.data.extension}`;

      const { error: uploadError } = await supabaseAdmin.storage
        .from("site-assets")
        .upload(fileName, validated.data.buffer, {
          contentType: validated.data.contentType,
          upsert: true,
        });

      if (uploadError) {
        return NextResponse.json(
          { error: `Cover image upload failed: ${uploadError.message}` },
          { status: 500 }
        );
      }

      const { data: urlData } = supabaseAdmin.storage
        .from("site-assets")
        .getPublicUrl(fileName);
      coverImageUrl = urlData.publicUrl;
    }

    const slug =
      title
        .toLowerCase()
        .replace(/[^\w\s-]/g, "")
        .replace(/\s+/g, "-")
        .slice(0, 96) || `story-${Date.now().toString(36)}`;

    const record: Database["public"]["Tables"]["healing_projects"]["Insert"] = {
      title,
      slug,
      subtitle,
      excerpt,
      content: contentPayload,
      published_at: publishedAt,
      ...(coverImageUrl ? { cover_image_url: coverImageUrl } : {}),
    };

    if (action === "update") {
      const id = ((formData.get("id") as string) || "").trim();
      if (!id) {
        return NextResponse.json({ error: "Missing ID for update" }, { status: 400 });
      }

      const { data: existingSlug } = await supabaseAdmin
        .from("healing_projects")
        .select("id")
        .eq("slug", slug)
        .neq("id", id)
        .maybeSingle();

      if (existingSlug) {
        record.slug = `${slug}-${Date.now().toString(36)}`;
      }

      const { data: existingProj } = await supabaseAdmin
        .from("healing_projects")
        .select("cover_image_url, slug")
        .eq("id", id)
        .maybeSingle();

      const { error } = await supabaseAdmin
        .from("healing_projects")
        .update(record)
        .eq("id", id);
      if (error) throw new Error(error.message);

      if (coverImageUrl && existingProj?.cover_image_url && existingProj.cover_image_url !== coverImageUrl) {
        await deleteSupabaseStorageUrl(existingProj.cover_image_url);
      }

      revalidatePath("/healing-projects");
      if (existingProj?.slug) revalidatePath(`/healing-projects/${existingProj.slug}`);
      revalidatePath(`/healing-projects/${record.slug}`);
      revalidatePath("/");
      return NextResponse.json({ success: true, message: "Healing project updated.", slug: record.slug });
    }

    if (!coverImageUrl) {
      record.cover_image_url = "/images/healing-projects-editorial.png";
    }

    const { data: existingSlug } = await supabaseAdmin
      .from("healing_projects")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();

    if (existingSlug) {
      record.slug = `${slug}-${Date.now().toString(36)}`;
    }

    const { data: created, error } = await supabaseAdmin
      .from("healing_projects")
      .insert(record)
      .select("id")
      .single();

    if (error || !created) {
      throw new Error(error?.message || "Failed to publish healing project");
    }

    revalidatePath("/healing-projects");
    revalidatePath(`/healing-projects/${record.slug}`);
    revalidatePath("/");
    return NextResponse.json({ success: true, id: created.id, slug: record.slug });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to process healing project";
    console.error("Error managing healing project:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
