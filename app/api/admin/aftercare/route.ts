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
      id?: string;
      title?: string;
      stage?: string;
      instructions?: string[] | string;
      warningNote?: string;
    };
    const { action, id, title, stage, instructions, warningNote } = body;

    if (action === "delete") {
      if (!id) {
        return NextResponse.json({ error: "Missing Aftercare ID" }, { status: 400 });
      }
      const { error } = await supabaseAdmin.from("aftercare").delete().eq("id", id);
      if (error) throw new Error(error.message);

      revalidatePath("/aftercare");
      revalidatePath("/");
      return NextResponse.json({ success: true, message: "Aftercare instruction deleted." });
    }

    const cleanTitle = title?.trim() || "";
    const cleanStage = stage?.trim() || "";

    if (!cleanTitle || !cleanStage) {
      return NextResponse.json({ error: "Title and Stage are required." }, { status: 400 });
    }

    const cleanInstructions: string[] = Array.isArray(instructions)
      ? instructions
          .filter((i): i is string => typeof i === "string" && i.trim().length > 0)
          .map((i) => i.trim())
      : typeof instructions === "string"
      ? instructions
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const record = {
      title: cleanTitle,
      stage: cleanStage,
      instructions: cleanInstructions,
      warning_note: warningNote?.trim() || "",
    };

    if (action === "update") {
      if (!id) {
        return NextResponse.json(
          { error: "Missing Aftercare ID for update" },
          { status: 400 }
        );
      }
      const { error } = await supabaseAdmin.from("aftercare").update(record).eq("id", id);
      if (error) throw new Error(error.message);

      revalidatePath("/aftercare");
      revalidatePath("/");
      return NextResponse.json({ success: true, message: "Aftercare instruction updated." });
    }

    const { data: created, error } = await supabaseAdmin
      .from("aftercare")
      .insert(record)
      .select("id")
      .single();

    if (error || !created) throw new Error(error?.message || "Failed to save aftercare");

    revalidatePath("/aftercare");
    revalidatePath("/");
    return NextResponse.json({ success: true, id: created.id });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to process aftercare";
    console.error("Error managing aftercare:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
