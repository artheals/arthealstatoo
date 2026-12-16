import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireStaff } from "@/lib/auth/requireStaff";
import { sanitizeNprAmount } from "@/lib/finance";
import { getStudioDateString, normalizeArtistKey } from "@/lib/slots";
import type {
  Database,
  SettlementEntry,
  SettlementEntryType,
} from "@/types/supabase";

type EntryRow = Database["public"]["Tables"]["artist_settlement_entries"]["Row"];

const MONTH_REGEX = /^\d{4}-\d{2}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_TYPES: readonly SettlementEntryType[] = ["advance", "deduction", "bonus"];

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    (error.message || "").toLowerCase().includes("artist_settlement_entries")
  );
}

function mapEntryRow(row: EntryRow): SettlementEntry {
  return {
    id: row.id,
    entryMonth: row.entry_month,
    artistName: row.artist_name,
    entryType: row.entry_type,
    label: row.label,
    amount: row.amount,
    entryDate: row.entry_date,
    notes: row.notes || "",
    createdByStaffId: row.created_by_staff_id,
    createdAt: row.created_at,
  };
}

export async function GET(req: Request) {
  const auth = await requireStaff(["admin", "manager", "artist"]);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const month = (searchParams.get("month") || "").trim();

    let query = supabaseAdmin
      .from("artist_settlement_entries")
      .select("*")
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (MONTH_REGEX.test(month)) {
      query = query.eq("entry_month", month);
    }

    const { data, error } = await query;

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json({ entries: [], migrationRequired: true });
      }
      console.error("Error loading settlement entries:", error);
      return NextResponse.json(
        { error: "Failed to load settlement entries" },
        { status: 500 }
      );
    }

    const rows = data || [];
    const scopedRows =
      auth.staff.role === "artist"
        ? rows.filter((row) => {
            const myKey = normalizeArtistKey(auth.staff.artistName || auth.staff.name);
            return Boolean(myKey && normalizeArtistKey(row.artist_name) === myKey);
          })
        : rows;

    return NextResponse.json({ entries: scopedRows.map(mapEntryRow) });
  } catch (err) {
    console.error("Error in settlements GET:", err);
    return NextResponse.json(
      { error: "Failed to load settlement entries" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff(["admin", "manager"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action.trim() : "create";

    if (action === "delete") {
      const id = typeof body.id === "string" ? body.id.trim() : "";
      if (!id) {
        return NextResponse.json({ error: "Entry ID is required" }, { status: 400 });
      }

      const { error } = await supabaseAdmin
        .from("artist_settlement_entries")
        .delete()
        .eq("id", id);

      if (error) {
        if (isMissingTableError(error)) {
          return NextResponse.json(
            { error: "Settlement entries table not migrated yet." },
            { status: 400 }
          );
        }
        throw new Error(error.message);
      }

      return NextResponse.json({ success: true, id });
    }

    if (action === "create") {
      const entryMonth =
        typeof body.entryMonth === "string" ? body.entryMonth.trim() : "";
      const artistName =
        typeof body.artistName === "string" ? body.artistName.trim() : "";
      const rawType = typeof body.entryType === "string" ? body.entryType.trim() : "advance";
      const label = typeof body.label === "string" ? body.label.trim().slice(0, 100) : "";
      const amount = sanitizeNprAmount(body.amount);
      const rawDate = typeof body.entryDate === "string" ? body.entryDate.trim() : "";
      const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 300) : "";

      if (!MONTH_REGEX.test(entryMonth)) {
        return NextResponse.json(
          { error: "Valid settlement month (YYYY-MM) is required." },
          { status: 400 }
        );
      }
      if (!artistName) {
        return NextResponse.json(
          { error: "Please select an artist for this settlement entry." },
          { status: 400 }
        );
      }
      if (!label) {
        return NextResponse.json(
          { error: "Please enter a label (e.g. Cash Advance, Cafe Bill, Khaja)." },
          { status: 400 }
        );
      }
      if (amount <= 0) {
        return NextResponse.json(
          { error: "Amount must be greater than Rs. 0." },
          { status: 400 }
        );
      }

      const entryType: SettlementEntryType = (VALID_TYPES as readonly string[]).includes(rawType)
        ? (rawType as SettlementEntryType)
        : "advance";
      const entryDate = DATE_REGEX.test(rawDate) ? rawDate : getStudioDateString(0);

      const { data: created, error } = await supabaseAdmin
        .from("artist_settlement_entries")
        .insert({
          entry_month: entryMonth,
          artist_name: artistName,
          entry_type: entryType,
          label,
          amount,
          entry_date: entryDate,
          notes,
          created_by_staff_id: auth.staff.id,
        })
        .select("*")
        .single();

      if (error || !created) {
        if (isMissingTableError(error)) {
          return NextResponse.json(
            {
              error:
                "Database migration required: run the Phase 2 payments & settlements SQL migration in Supabase first.",
            },
            { status: 400 }
          );
        }
        throw new Error(error?.message || "Failed to save settlement entry");
      }

      return NextResponse.json({
        success: true,
        entry: mapEntryRow(created),
      });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Settlement operation failed";
    console.error("Error in settlements POST:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
