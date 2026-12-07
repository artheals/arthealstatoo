import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/requireStaff";
import { validateImageFile } from "@/lib/upload";
import { deleteSupabaseStorageUrl } from "@/lib/storage-cleanup";
import type { Database } from "@/types/supabase";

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
        .from("artists")
        .select("avatar_url")
        .eq("id", id)
        .maybeSingle();

      const { error } = await supabaseAdmin.from("artists").delete().eq("id", id);
      if (error) throw new Error(error.message);

      if (existing?.avatar_url) {
        await deleteSupabaseStorageUrl(existing.avatar_url);
      }

      revalidatePath("/artists");
      revalidatePath("/");
      return NextResponse.json({ success: true });
    }

    const name = ((formData.get("name") as string) || "").trim();
    const specialty = ((formData.get("specialty") as string) || "").trim();
    const bio = ((formData.get("bio") as string) || "").trim();
    const instagram = ((formData.get("instagram") as string) || "").trim();
    const file = formData.get("avatar") as File | null;

    if (!name || !specialty) {
      return NextResponse.json(
        { error: "Artist name and specialty are required." },
        { status: 400 }
      );
    }

    let avatarUrl: string | undefined;

    if (file && file.size > 0) {
      const validated = await validateImageFile(file);
      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      const fileName = `artist-${Date.now()}-${Math.random().toString(36).substring(2, 7)}.${validated.data.extension}`;

      const { error: uploadError } = await supabaseAdmin.storage
        .from("avatars")
        .upload(fileName, validated.data.buffer, {
          contentType: validated.data.contentType,
          upsert: true,
        });

      if (uploadError) {
        return NextResponse.json(
          { error: `Avatar upload failed: ${uploadError.message}` },
          { status: 500 }
        );
      }

      const { data: urlData } = supabaseAdmin.storage
        .from("avatars")
        .getPublicUrl(fileName);
      avatarUrl = urlData.publicUrl;
    }

    const slug =
      name
        .toLowerCase()
        .replace(/[^\w\s-]/g, "")
        .replace(/\s+/g, "-") || `artist-${Date.now().toString(36)}`;

    const record: Database["public"]["Tables"]["artists"]["Insert"] = {
      name,
      slug,
      specialty,
      bio,
      instagram,
      ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
    };

    if (action === "update") {
      const id = ((formData.get("id") as string) || "").trim();
      if (!id) return NextResponse.json({ error: "Missing ID" }, { status: 400 });

      const { data: existingSlug } = await supabaseAdmin
        .from("artists")
        .select("id")
        .eq("slug", slug)
        .neq("id", id)
        .maybeSingle();

      if (existingSlug) {
        record.slug = `${slug}-${Date.now().toString(36)}`;
      }

      const { data: existingArtist } = await supabaseAdmin
        .from("artists")
        .select("avatar_url")
        .eq("id", id)
        .maybeSingle();

      const { error } = await supabaseAdmin.from("artists").update(record).eq("id", id);
      if (error) throw new Error(error.message);

      if (avatarUrl && existingArtist?.avatar_url && existingArtist.avatar_url !== avatarUrl) {
        await deleteSupabaseStorageUrl(existingArtist.avatar_url);
      }

      revalidatePath("/artists");
      revalidatePath("/");
      return NextResponse.json({ success: true });
    }

    const { data: existingSlug } = await supabaseAdmin
      .from("artists")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();

    if (existingSlug) {
      record.slug = `${slug}-${Date.now().toString(36)}`;
    }

    const { data: created, error } = await supabaseAdmin
      .from("artists")
      .insert(record)
      .select("id")
      .single();

    if (error || !created) throw new Error(error?.message || "Failed to create artist");

    revalidatePath("/artists");
    revalidatePath("/");
    return NextResponse.json({ success: true, id: created.id });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to process artist";
    console.error("Error managing artist in Supabase:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
