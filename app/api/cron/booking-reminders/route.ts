import crypto from "crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getSiteSettings } from "@/lib/supabase/queries";
import { dispatchNotification } from "@/lib/notifications";
import { requireStaff } from "@/lib/auth/requireStaff";
import { getStudioDateString } from "@/lib/slots";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidCronRequest(req: Request): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) return false;

  const authHeader = req.headers.get("authorization") || "";
  const expected = `Bearer ${cronSecret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function authorizeCronOrAdmin(req: Request) {
  if (isValidCronRequest(req)) {
    return { ok: true as const, actor: "cron" as const };
  }
  const staffAuth = await requireStaff(["admin"]);
  if (staffAuth.ok) {
    return { ok: true as const, actor: "admin" as const };
  }
  return {
    ok: false as const,
    response: NextResponse.json(
      { error: "Unauthorized. Valid CRON_SECRET or Admin session required." },
      { status: 401 }
    ),
  };
}

async function runTomorrowReminders() {
  const tomorrowStr = getStudioDateString(1); // Tomorrow in Asia/Kathmandu
  const settings = await getSiteSettings();
  const studio = {
    studioName: settings?.studioName,
    phone: settings?.phone,
    email: settings?.email,
    address: settings?.address,
    googleMapsUrl: settings?.googleMapsUrl,
  };

  const { data: rows, error } = await supabaseAdmin
    .from("bookings")
    .select("*")
    .eq("requested_date", tomorrowStr)
    .eq("status", "confirmed")
    .eq("is_archived", false);

  if (error) {
    throw new Error(error.message);
  }

  const eligibleRows = (rows || []).filter(
    (b) => Boolean(b.client_email && EMAIL_REGEX.test(b.client_email.trim()))
  );

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  let previewMode = false;

  for (const b of eligibleRows) {
    const existingLog =
      b.notification_log && typeof b.notification_log === "object"
        ? (b.notification_log as Record<string, unknown>)
        : {};

    // Idempotent guard: never send duplicate reminders for the same confirmed date
    if (existingLog.reminderSentForDate === tomorrowStr) {
      skipped += 1;
      continue;
    }

    const notifResult = await dispatchNotification(
      "reminder",
      {
        bookingRef: b.booking_ref,
        clientName: b.client_name,
        clientEmail: b.client_email || undefined,
        clientPhone: b.client_phone || undefined,
        requestedDate: b.requested_date,
        requestedTimeSlot: b.requested_time_slot,
        preferredArtist: b.preferred_artist || undefined,
        placement: b.placement || undefined,
        size: b.size || undefined,
        concept: b.concept || undefined,
      },
      studio
    );

    if (notifResult.mode === "test") {
      previewMode = true;
      skipped += 1;
      continue;
    }

    if (notifResult.deliveredLive) {
      sent += 1;
      const mergedLog = {
        ...existingLog,
        reminderSentForDate: tomorrowStr,
        reminderSentAt: notifResult.timestamp,
        reminderEmailId: notifResult.emailId,
      };
      await supabaseAdmin
        .from("bookings")
        .update({ notification_log: mergedLog })
        .eq("id", b.id);
    } else {
      failed += 1;
    }
  }

  return {
    success: true,
    targetDate: tomorrowStr,
    eligible: eligibleRows.length,
    sent,
    skipped,
    failed,
    mode: previewMode ? "preview" : "live",
  };
}

export async function GET(req: Request) {
  const auth = await authorizeCronOrAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const summary = await runTomorrowReminders();
    return NextResponse.json({ ...summary, triggeredBy: auth.actor });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Reminder job failed";
    console.error("Booking reminder cron failed:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  return GET(req);
}
