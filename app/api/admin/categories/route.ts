import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/requireStaff";

export async function POST(req: Request) {
  const auth = await requireStaff(["admin", "manager"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as { categoriesList?: unknown };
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
