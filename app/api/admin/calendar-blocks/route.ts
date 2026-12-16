import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireStaff } from "@/lib/auth/requireStaff";
import { normalizeArtistKey, shiftDateString } from "@/lib/slots";
import type {
  CalendarBlock,
  CalendarBlockApprovalStatus,
  CalendarBlockScope,
  CalendarBlockType,
  Database,
} from "@/types/supabase";

type CalendarBlockRow = Database["public"]["Tables"]["calendar_blocks"]["Row"];

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_SCOPES: readonly CalendarBlockScope[] = ["studio", "artist"];
const VALID_BLOCK_TYPES: readonly CalendarBlockType[] = [
  "off",
  "holiday",
  "convention",
  "partial",
];
const MAX_RANGE_DAYS = 14;

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    (error.message || "").toLowerCase().includes("calendar_blocks")
  );
}

function mapBlockRow(row: CalendarBlockRow): CalendarBlock {
  const approvalStatus: CalendarBlockApprovalStatus =
    row.approval_status === "pending" || row.approval_status === "declined"
      ? row.approval_status
      : "approved";
  return {
    id: row.id,
    blockDate: row.block_date,
    scope: row.scope,
    artistId: row.artist_id,
    artistName: row.artist_name,
    blockType: row.block_type,
    title: row.title,
    notes: row.notes || "",
    approvalStatus,
    reviewedByStaffId: row.reviewed_by_staff_id ?? null,
    reviewedAt: row.reviewed_at ?? null,
    reviewNote: row.review_note || "",
    createdByStaffId: row.created_by_staff_id,
    createdAt: row.created_at,
  };
}

function expandDateRange(startDate: string, endDate?: string): string[] {
  if (!endDate || !DATE_REGEX.test(endDate) || endDate <= startDate) {
    return [startDate];
  }
  const dates: string[] = [];
  let cursor = startDate;
  for (let i = 0; i < MAX_RANGE_DAYS; i++) {
    dates.push(cursor);
    if (cursor >= endDate) break;
    cursor = shiftDateString(cursor, 1);
  }
  return dates;
}

export async function GET(req: Request) {
  const auth = await requireStaff(["admin", "manager", "artist"]);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const from = (searchParams.get("from") || "").trim();
    const to = (searchParams.get("to") || "").trim();

    let query = supabaseAdmin
      .from("calendar_blocks")
      .select("*")
      .order("block_date", { ascending: true })
      .order("created_at", { ascending: true });

    if (DATE_REGEX.test(from)) {
      query = query.gte("block_date", from);
    }
    if (DATE_REGEX.test(to)) {
      query = query.lte("block_date", to);
    }

    const { data, error } = await query;

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json({ blocks: [], migrationRequired: true });
      }
      console.error("Error loading calendar blocks:", error);
      return NextResponse.json({ error: "Failed to load calendar blocks" }, { status: 500 });
    }

    const rows = data || [];
    const scopedRows =
      auth.staff.role === "artist"
        ? rows.filter((row) => {
            if (row.scope === "studio") return true;
            if (auth.staff.artistId && row.artist_id === auth.staff.artistId) return true;
            const targetKey = normalizeArtistKey(auth.staff.artistName || auth.staff.name);
            return Boolean(targetKey && normalizeArtistKey(row.artist_name) === targetKey);
          })
        : rows;

    return NextResponse.json({ blocks: scopedRows.map(mapBlockRow) });
  } catch (err) {
    console.error("Error in calendar-blocks GET:", err);
    return NextResponse.json({ error: "Failed to load calendar blocks" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff(["admin", "manager", "artist"]);
  if (!auth.ok) return auth.response;

  const isArtist = auth.staff.role === "artist";

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action.trim() : "create";

    if (action === "review") {
      if (isArtist) {
        return NextResponse.json(
          { error: "Only Studio Admin or Manager can approve or decline leave requests." },
          { status: 403 }
        );
      }

      const rawIds = Array.isArray(body.ids)
        ? body.ids.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        : typeof body.id === "string" && body.id.trim()
        ? [body.id.trim()]
        : [];
      const targetIds = Array.from(new Set(rawIds.map((v) => v.trim())));
      const decision = typeof body.decision === "string" ? body.decision.trim() : "";
      const reviewNote =
        typeof body.reviewNote === "string" ? body.reviewNote.trim().slice(0, 240) : "";

      if (targetIds.length === 0) {
        return NextResponse.json(
          { error: "At least one calendar block ID is required." },
          { status: 400 }
        );
      }
      if (decision !== "approved" && decision !== "declined") {
        return NextResponse.json(
          { error: "Decision must be either 'approved' or 'declined'." },
          { status: 400 }
        );
      }

      const { data: updated, error: updateErr } = await supabaseAdmin
        .from("calendar_blocks")
        .update({
          approval_status: decision,
          reviewed_by_staff_id: auth.staff.id,
          reviewed_at: new Date().toISOString(),
          review_note: reviewNote,
        })
        .in("id", targetIds)
        .select("*");

      if (updateErr) {
        if (isMissingTableError(updateErr)) {
          return NextResponse.json(
            { error: "Calendar blocks table not migrated yet." },
            { status: 400 }
          );
        }
        throw new Error(updateErr.message);
      }

      revalidatePath("/admin");
      revalidatePath("/inquire");
      return NextResponse.json({
        success: true,
        blocks: (updated || []).map(mapBlockRow),
      });
    }

    if (action === "delete") {
      const rawIds = Array.isArray(body.ids)
        ? body.ids.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        : typeof body.id === "string" && body.id.trim()
        ? [body.id.trim()]
        : [];
      const targetIds = Array.from(new Set(rawIds.map((v) => v.trim())));

      if (targetIds.length === 0) {
        return NextResponse.json({ error: "Block ID is required" }, { status: 400 });
      }

      const { data: existingRows, error: lookupErr } = await supabaseAdmin
        .from("calendar_blocks")
        .select("*")
        .in("id", targetIds);

      if (lookupErr) {
        if (isMissingTableError(lookupErr)) {
          return NextResponse.json(
            { error: "Calendar blocks table not migrated yet." },
            { status: 400 }
          );
        }
        throw new Error(lookupErr.message);
      }

      if (!existingRows || existingRows.length === 0) {
        return NextResponse.json({ error: "Calendar block not found" }, { status: 404 });
      }

      if (isArtist) {
        const myArtistKey = normalizeArtistKey(auth.staff.artistName || auth.staff.name);
        const unauthorized = existingRows.some((existing) => {
          const ownsBlock =
            existing.scope === "artist" &&
            ((auth.staff.artistId && existing.artist_id === auth.staff.artistId) ||
              (myArtistKey && normalizeArtistKey(existing.artist_name) === myArtistKey) ||
              existing.created_by_staff_id === auth.staff.id);
          return !ownsBlock;
        });
        if (unauthorized) {
          return NextResponse.json(
            { error: "You can only remove your own off-day or holiday requests." },
            { status: 403 }
          );
        }
      }

      const { error: deleteErr } = await supabaseAdmin
        .from("calendar_blocks")
        .delete()
        .in("id", targetIds);

      if (deleteErr) throw new Error(deleteErr.message);

      revalidatePath("/admin");
      revalidatePath("/inquire");
      return NextResponse.json({ success: true, id: targetIds[0], ids: targetIds });
    }

    if (action === "create") {
      const startDate =
        typeof body.startDate === "string" ? body.startDate.trim() : "";
      const endDate =
        typeof body.endDate === "string" ? body.endDate.trim() : "";

      if (!DATE_REGEX.test(startDate)) {
        return NextResponse.json(
          { error: "Please choose a valid start date." },
          { status: 400 }
        );
      }

      const rawScope = typeof body.scope === "string" ? body.scope.trim() : "artist";
      const scope: CalendarBlockScope = isArtist
        ? "artist"
        : (VALID_SCOPES as readonly string[]).includes(rawScope)
        ? (rawScope as CalendarBlockScope)
        : "artist";

      const rawType = typeof body.blockType === "string" ? body.blockType.trim() : "off";
      const blockType: CalendarBlockType = (VALID_BLOCK_TYPES as readonly string[]).includes(
        rawType
      )
        ? (rawType as CalendarBlockType)
        : "off";

      const defaultTitle =
        blockType === "holiday"
          ? "Studio Holiday"
          : blockType === "convention"
          ? "Tattoo Convention"
          : blockType === "partial"
          ? "Partial Availability"
          : "Day Off";

      const title =
        typeof body.title === "string" && body.title.trim()
          ? body.title.trim().slice(0, 80)
          : defaultTitle;
      const notes =
        typeof body.notes === "string" ? body.notes.trim().slice(0, 300) : "";

      let artistId: string | null = null;
      let artistName: string | null = null;

      if (scope === "artist") {
        if (isArtist) {
          artistId = auth.staff.artistId ?? null;
          artistName = auth.staff.artistName || auth.staff.name;
        } else {
          const rawArtistId =
            typeof body.artistId === "string" ? body.artistId.trim() : "";
          const rawArtistName =
            typeof body.artistName === "string" ? body.artistName.trim() : "";
          artistId = rawArtistId && UUID_REGEX.test(rawArtistId) ? rawArtistId : null;
          artistName = rawArtistName || null;

          if (!artistId && !artistName) {
            return NextResponse.json(
              { error: "Please select which resident artist this block applies to." },
              { status: 400 }
            );
          }
        }
      }

      const dates = expandDateRange(startDate, endDate);
      const approvalStatus: CalendarBlockApprovalStatus = isArtist ? "pending" : "approved";
      const insertRows: Database["public"]["Tables"]["calendar_blocks"]["Insert"][] =
        dates.map((blockDate) => ({
          block_date: blockDate,
          scope,
          artist_id: artistId,
          artist_name: artistName,
          block_type: blockType,
          title,
          notes,
          approval_status: approvalStatus,
          reviewed_by_staff_id: isArtist ? null : auth.staff.id,
          reviewed_at: isArtist ? null : new Date().toISOString(),
          review_note: "",
          created_by_staff_id: auth.staff.id,
        }));

      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from("calendar_blocks")
        .insert(insertRows)
        .select("*");

      if (insertErr) {
        if (isMissingTableError(insertErr)) {
          return NextResponse.json(
            {
              error:
                "Database migration required: run the calendar_blocks SQL migration in Supabase first.",
            },
            { status: 400 }
          );
        }
        throw new Error(insertErr.message);
      }

      revalidatePath("/admin");
      revalidatePath("/inquire");
      return NextResponse.json({
        success: true,
        blocks: (inserted || []).map(mapBlockRow),
      });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to save calendar block";
    console.error("Error in calendar-blocks POST:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
