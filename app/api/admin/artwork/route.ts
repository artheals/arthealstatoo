import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/requireStaff";
import { validateImageFile } from "@/lib/upload";

export async function POST(req: Request) {
  const auth = await requireStaff(["admin", "manager"]);
  if (!auth.ok) return auth.response;

  try {
    const formData = await req.formData();
    const action = ((formData.get("action") as string) || "").trim();

    if (action === "delete") {
      const id = ((formData.get("id") as string) || "").trim();
      if (!id) return NextResponse.json({ error: "Missing ID" }, { status: 400 });

      const { error } = await supabaseAdmin.from("artworks").delete().eq("id", id);
      if (error) throw new Error(error.message);

      revalidatePath("/gallery");
      revalidatePath("/");
      return NextResponse.json({ success: true });
    }

    const title = ((formData.get("title") as string) || "").trim();
    const style = ((formData.get("style") as string) || "").trim();
    const featured = formData.get("featured") === "true";
    const description = ((formData.get("description") as string) || "").trim();
    const file = formData.get("image") as File | null;

    if (!title) {
      return NextResponse.json({ error: "Artwork title is required" }, { status: 400 });
    }

    let imageUrl = "/images/selected-works/heart.png";

    if (file && file.size > 0) {
      const validated = await validateImageFile(file);
      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      const fileName = `artwork-${Date.now()}-${Math.random().toString(36).substring(2, 7)}.${validated.data.extension}`;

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
      imageUrl = urlData.publicUrl;
    }

    let categoryId: string | null = null;
    if (style) {
      const { data: cat } = await supabaseAdmin
        .from("categories")
        .select("id")
        .ilike("title", style)
        .limit(1)
        .maybeSingle();

      if (cat) {
        categoryId = cat.id;
      }
    }

    const slug = title
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "-");

    const { data: created, error } = await supabaseAdmin
      .from("artworks")
      .insert({
        title,
        slug,
        style: style || null,
        category_id: categoryId,
        image_url: imageUrl,
        featured,
        description,
      })
      .select("id")
      .single();

    if (error || !created) throw new Error(error?.message || "Failed to save artwork");

    revalidatePath("/gallery");
    revalidatePath("/");
    return NextResponse.json({ success: true, id: created.id });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to process artwork";
    console.error("Error creating/deleting artwork:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
