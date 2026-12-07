import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/requireStaff";

export async function POST(req: Request) {
  const auth = await requireStaff(["admin", "manager"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      action?: string;
      oldTitle?: unknown;
      newTitle?: unknown;
      categoriesList?: unknown;
    };

    if (body.action === "rename") {
      const oldTitle = typeof body.oldTitle === "string" ? body.oldTitle.trim() : "";
      const newTitle = typeof body.newTitle === "string" ? body.newTitle.trim() : "";

      if (!oldTitle || !newTitle) {
        return NextResponse.json(
          { error: "Both current and new category names are required." },
          { status: 400 }
        );
      }

      if (oldTitle.toLowerCase() === newTitle.toLowerCase()) {
        return NextResponse.json({ success: true });
      }

      const { data: targetCat, error: findErr } = await supabaseAdmin
        .from("categories")
        .select("id, title")
        .ilike("title", oldTitle)
        .limit(1)
        .maybeSingle();

      if (findErr) throw new Error(findErr.message);
      if (!targetCat) {
        return NextResponse.json(
          { error: `Style category "${oldTitle}" was not found.` },
          { status: 404 }
        );
      }

      const { data: conflict } = await supabaseAdmin
        .from("categories")
        .select("id")
        .ilike("title", newTitle)
        .neq("id", targetCat.id)
        .limit(1)
        .maybeSingle();

      if (conflict) {
        return NextResponse.json(
          { error: `Style category "${newTitle}" already exists.` },
          { status: 409 }
        );
      }

      const { error: updErr } = await supabaseAdmin
        .from("categories")
        .update({ title: newTitle })
        .eq("id", targetCat.id);
      if (updErr) throw new Error(updErr.message);

      // Keep artworks.style text in sync with renamed category
      await supabaseAdmin
        .from("artworks")
        .update({ style: newTitle })
        .eq("category_id", targetCat.id);

      revalidatePath("/gallery");
      revalidatePath("/");
      return NextResponse.json({ success: true });
    }

    const { categoriesList } = body;

    if (!Array.isArray(categoriesList)) {
      return NextResponse.json(
        { error: "categoriesList must be an array" },
        { status: 400 }
      );
    }

    const titles = Array.from(
      new Set(
        categoriesList
          .map((t) => (typeof t === "string" ? t.trim() : ""))
          .filter(Boolean)
      )
    );

    if (titles.length > 0) {
      const { error: upsertError } = await supabaseAdmin
        .from("categories")
        .upsert(
          titles.map((title, i) => ({
            title,
            sort_order: i + 1,
          })),
          { onConflict: "title" }
        );

      if (upsertError) throw new Error(upsertError.message);
    }

    const { data: currentCats, error: listErr } = await supabaseAdmin
      .from("categories")
      .select("id, title");
    if (listErr) throw new Error(listErr.message);

    const skippedInUse: string[] = [];

    if (currentCats) {
      const toRemove = currentCats.filter((cat) => !titles.includes(cat.title));
      for (const cat of toRemove) {
        const { count, error: countErr } = await supabaseAdmin
          .from("artworks")
          .select("id", { count: "exact", head: true })
          .eq("category_id", cat.id);

        if (countErr) throw new Error(countErr.message);

        if (!count || count === 0) {
          const { error: delErr } = await supabaseAdmin
            .from("categories")
            .delete()
            .eq("id", cat.id);
          if (delErr) throw new Error(delErr.message);
        } else {
          skippedInUse.push(cat.title);
        }
      }
    }

    revalidatePath("/gallery");
    revalidatePath("/");
    return NextResponse.json({ success: true, skippedInUse });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to save categories";
    console.error("Error saving categories in Supabase:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
