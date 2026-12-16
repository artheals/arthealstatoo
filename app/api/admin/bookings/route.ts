import crypto from "crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getSiteSettings } from "@/lib/supabase/queries";
import { dispatchNotification, type BookingEmailEvent } from "@/lib/notifications";
import {
  requireStaff,
  isBookingOwnedByArtist,
} from "@/lib/auth/requireStaff";
import { getStudioDateString } from "@/lib/slots";
import { deleteSupabaseStorageUrl } from "@/lib/storage-cleanup";
import { sanitizeNprAmount } from "@/lib/finance";
import type {
  Database,
  Booking,
  DepositStatus,
  PaymentMethod,
} from "@/types/supabase";

type BookingRow = Database["public"]["Tables"]["bookings"]["Row"];
type BookingStatus = "pending" | "hold" | "confirmed" | "completed" | "cancelled";
type BookingSource = "online" | "walk-in" | "phone" | "dm";

const VALID_STATUSES: readonly BookingStatus[] = [
  "pending",
  "hold",
  "confirmed",
  "completed",
  "cancelled",
];
const VALID_SOURCES: readonly BookingSource[] = ["online", "walk-in", "phone", "dm"];
const VALID_PAYMENT_METHODS: readonly PaymentMethod[] = [
  "cash",
  "esewa",
  "fonepay",
  "bank",
  "card",
  "mixed",
];
const VALID_DEPOSIT_STATUSES: readonly DepositStatus[] = [
  "unpaid",
  "paid",
  "forfeited",
  "refunded",
];

function extractPaymentFields(body: Record<string, unknown>): {
  deposit_amount?: number;
  final_payment?: number;
  tip_amount?: number;
  payment_method?: PaymentMethod;
  deposit_status?: DepositStatus;
} {
  const fields: {
    deposit_amount?: number;
    final_payment?: number;
    tip_amount?: number;
    payment_method?: PaymentMethod;
    deposit_status?: DepositStatus;
  } = {};

  if (body.depositAmount !== undefined) {
    fields.deposit_amount = sanitizeNprAmount(body.depositAmount);
  }
  if (body.finalPayment !== undefined) {
    fields.final_payment = sanitizeNprAmount(body.finalPayment);
  }
  if (body.tipAmount !== undefined) {
    fields.tip_amount = sanitizeNprAmount(body.tipAmount);
  }
  if (
    typeof body.paymentMethod === "string" &&
    (VALID_PAYMENT_METHODS as readonly string[]).includes(body.paymentMethod)
  ) {
    fields.payment_method = body.paymentMethod as PaymentMethod;
  }
  if (
    typeof body.depositStatus === "string" &&
    (VALID_DEPOSIT_STATUSES as readonly string[]).includes(body.depositStatus)
  ) {
    fields.deposit_status = body.depositStatus as DepositStatus;
  } else if (fields.deposit_amount !== undefined && fields.deposit_amount > 0) {
    fields.deposit_status = "paid";
  }

  return fields;
}
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function buildNotificationLogPayload(
  event: BookingEmailEvent,
  notifResult: Awaited<ReturnType<typeof dispatchNotification>>
) {
  return {
    event,
    timestamp: notifResult.timestamp,
    mode: notifResult.mode,
    deliveredLive: notifResult.deliveredLive,
    emailId: notifResult.emailId,
    error: notifResult.deliveryError,
    emailPreview: { subject: notifResult.email.subject },
    whatsappPreview: {
      text: notifResult.whatsapp.text,
      link: notifResult.whatsapp.link,
    },
  };
}

function mapBookingRow(b: BookingRow): Booking {
  return {
    _id: b.id,
    bookingRef: b.booking_ref,
    clientName: b.client_name,
    clientEmail: b.client_email ?? undefined,
    clientPhone: b.client_phone ?? undefined,
    bookingSource: b.booking_source,
    requestedDate: b.requested_date,
    requestedTimeSlot: b.requested_time_slot,
    preferredArtist: b.preferred_artist ?? undefined,
    placement: b.placement ?? undefined,
    size: b.size ?? undefined,
    concept: b.concept ?? undefined,
    healthNotes: b.health_notes ?? undefined,
    referenceImage: b.reference_image_url ? { url: b.reference_image_url } : null,
    reference_image_url: b.reference_image_url ?? undefined,
    status: b.status,
    isArchived: b.is_archived,
    archivedAt: b.archived_at ?? undefined,
    adminNotes: b.admin_notes ?? undefined,
    submittedAt: b.submitted_at,
    confirmedAt: b.confirmed_at ?? undefined,
    notificationLog: b.notification_log ? JSON.stringify(b.notification_log) : null,
    referredByName: b.referred_by_name ?? undefined,
    referredByEmail: b.referred_by_email ?? undefined,
    referredByStaffId: b.referred_by_staff_id ?? undefined,
    depositAmount: typeof b.deposit_amount === "number" ? b.deposit_amount : 0,
    finalPayment: typeof b.final_payment === "number" ? b.final_payment : 0,
    tipAmount: typeof b.tip_amount === "number" ? b.tip_amount : 0,
    paymentMethod: b.payment_method ?? "cash",
    depositStatus: b.deposit_status ?? "unpaid",
  };
}

function generateBookingRef(source: BookingSource): string {
  const prefix =
    source === "walk-in"
      ? "AH-W"
      : source === "phone"
      ? "AH-P"
      : source === "dm"
      ? "AH-D"
      : "AH-M";
  const code = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}${code}`;
}

export async function GET(req: Request) {
  const auth = await requireStaff(["admin", "manager", "artist"]);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const filterReferredByEmail = searchParams.get("filterReferredByEmail");

    let query = supabaseAdmin
      .from("bookings")
      .select("*")
      .order("requested_date", { ascending: true })
      .order("submitted_at", { ascending: false });

    if (status && (VALID_STATUSES as readonly string[]).includes(status)) {
      query = query
        .eq("status", status as BookingStatus)
        .eq("is_archived", false);
    }

    if (auth.staff.role !== "artist" && filterReferredByEmail?.trim()) {
      query = query.ilike("referred_by_email", filterReferredByEmail.trim());
    }

    const { data: bookings, error } = await query;

    if (error) {
      console.error("Error fetching bookings from Supabase:", error);
      return NextResponse.json({ error: "Failed to load bookings" }, { status: 500 });
    }

    const rows = bookings || [];
    const scopedRows =
      auth.staff.role === "artist"
        ? rows.filter((b) => isBookingOwnedByArtist(b, auth.staff))
        : rows;

    return NextResponse.json({ bookings: scopedRows.map(mapBookingRow) });
  } catch (err: unknown) {
    console.error("Error in admin bookings GET:", err);
    return NextResponse.json({ error: "Failed to load bookings" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff(["admin", "manager", "artist"]);
  if (!auth.ok) return auth.response;

  const isArtist = auth.staff.role === "artist";

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : undefined;
    const id = typeof body.id === "string" ? body.id.trim() : "";

    // ─── 1. MANUAL / ARTIST CREATE BOOKING ─────────────────────────────────
    if (action === "create") {
      const clientName =
        typeof body.clientName === "string" ? body.clientName.trim() : "";
      const clientPhone =
        typeof body.clientPhone === "string" ? body.clientPhone.trim() : "";
      const clientEmail =
        typeof body.clientEmail === "string" ? body.clientEmail.trim() : "";
      const rawSource =
        typeof body.bookingSource === "string" ? body.bookingSource.trim() : "walk-in";
      const requestedDate =
        typeof body.requestedDate === "string" && DATE_REGEX.test(body.requestedDate.trim())
          ? body.requestedDate.trim()
          : getStudioDateString(0);
      const requestedTimeSlot =
        typeof body.requestedTimeSlot === "string" && body.requestedTimeSlot.trim()
          ? body.requestedTimeSlot.trim()
          : "Immediate Walk-in (Live Session)";
      const preferredArtist =
        typeof body.preferredArtist === "string" && body.preferredArtist.trim()
          ? body.preferredArtist.trim()
          : isArtist
          ? auth.staff.artistName || auth.staff.name
          : "Any Available Artist";
      const placement =
        typeof body.placement === "string" ? body.placement.trim() : "";
      const size = typeof body.size === "string" ? body.size.trim() : "";
      const concept = typeof body.concept === "string" ? body.concept.trim() : "";
      const adminNotes =
        typeof body.adminNotes === "string" ? body.adminNotes.trim() : "";

      if (!clientName) {
        return NextResponse.json({ error: "Client name is required" }, { status: 400 });
      }

      const bookingSource: BookingSource = isArtist
        ? "dm"
        : (VALID_SOURCES as readonly string[]).includes(rawSource)
        ? (rawSource as BookingSource)
        : "walk-in";

      // Artists always submit as `pending` for admin approval and are strictly self-attributed.
      let bookingStatus: BookingStatus = "pending";
      if (!isArtist) {
        const rawStatus =
          typeof body.status === "string" ? body.status.trim() : "confirmed";
        bookingStatus = (VALID_STATUSES as readonly string[]).includes(rawStatus)
          ? (rawStatus as BookingStatus)
          : "confirmed";
      }

      let referredByName: string | null = null;
      let referredByEmail: string | null = null;
      let referredByStaffId: string | null = null;

      if (isArtist) {
        referredByName = auth.staff.name;
        referredByEmail = auth.staff.email;
        referredByStaffId = auth.staff.id;
      } else {
        referredByName =
          typeof body.referredByName === "string" && body.referredByName.trim()
            ? body.referredByName.trim()
            : null;
        referredByEmail =
          typeof body.referredByEmail === "string" && body.referredByEmail.trim()
            ? body.referredByEmail.trim().toLowerCase()
            : null;

        if (referredByEmail) {
          const { data: matchedStaff } = await supabaseAdmin
            .from("staff")
            .select("id, name")
            .ilike("email", referredByEmail)
            .maybeSingle();
          if (matchedStaff) {
            referredByStaffId = matchedStaff.id;
            if (!referredByName) referredByName = matchedStaff.name;
          }
        }
      }

      const now = new Date().toISOString();

      // Support multi-day sleeve / full-day bookings via optional additionalDates[] (up to 10 total days)
      const rawExtraDates = Array.isArray(body.additionalDates) ? body.additionalDates : [];
      const extraDates = rawExtraDates
        .filter((d): d is string => typeof d === "string" && DATE_REGEX.test(d.trim()))
        .map((d) => d.trim());
      const allSessionDates = Array.from(new Set([requestedDate, ...extraDates]))
        .sort()
        .slice(0, 10);

      const createdRows: BookingRow[] = [];
      let insertErrorMessage = "Failed to create booking";
      const paymentFields = !isArtist ? extractPaymentFields(body) : {};

      for (let dayIdx = 0; dayIdx < allSessionDates.length; dayIdx++) {
        const sessionDate = allSessionDates[dayIdx];
        const multiDayTag =
          allSessionDates.length > 1
            ? `Session Day ${dayIdx + 1} of ${allSessionDates.length}`
            : "";
        const rowAdminNotes = [adminNotes, multiDayTag].filter(Boolean).join(" • ");
        // Apply upfront deposit/payment only to Day 1 so multi-day totals are never double-counted
        const rowPaymentFields = dayIdx === 0 ? paymentFields : {};

        let insertedRow: BookingRow | null = null;
        // Retry up to 3 times if a unique booking_ref collision occurs
        for (let attempt = 0; attempt < 3; attempt++) {
          const bookingRef = generateBookingRef(bookingSource);
          const { data, error } = await supabaseAdmin
            .from("bookings")
            .insert({
              booking_ref: bookingRef,
              client_name: clientName,
              client_phone: clientPhone || null,
              client_email: clientEmail || null,
              booking_source: bookingSource,
              requested_date: sessionDate,
              requested_time_slot: requestedTimeSlot,
              preferred_artist: preferredArtist,
              placement: placement || null,
              size: size || null,
              concept: concept || null,
              status: bookingStatus,
              admin_notes: rowAdminNotes,
              submitted_at: now,
              confirmed_at: bookingStatus === "confirmed" ? now : null,
              is_archived: false,
              referred_by_name: referredByName,
              referred_by_email: referredByEmail,
              referred_by_staff_id: referredByStaffId,
              ...rowPaymentFields,
            })
            .select("*")
            .single();

          if (!error && data) {
            insertedRow = data;
            break;
          }
          insertErrorMessage = error?.message || insertErrorMessage;
          if (error?.code !== "23505") {
            break;
          }
        }

        if (!insertedRow) {
          if (createdRows.length === 0) {
            return NextResponse.json({ error: insertErrorMessage }, { status: 500 });
          }
          break;
        }
        createdRows.push(insertedRow);
      }

      let created: BookingRow = createdRows[0];

      // Auto-send confirmation email on front-desk confirmed bookings when a valid client email is provided
      if (!isArtist && bookingStatus === "confirmed" && EMAIL_REGEX.test(clientEmail)) {
        try {
          const settings = await getSiteSettings();
          const studio = {
            studioName: settings?.studioName,
            phone: settings?.phone,
            email: settings?.email,
            address: settings?.address,
            googleMapsUrl: settings?.googleMapsUrl,
          };
          const notifResult = await dispatchNotification(
            "confirmed",
            {
              bookingRef: created.booking_ref,
              clientName: created.client_name,
              clientEmail: created.client_email || undefined,
              clientPhone: created.client_phone || undefined,
              requestedDate: created.requested_date,
              requestedTimeSlot: created.requested_time_slot,
              preferredArtist: created.preferred_artist || undefined,
              placement: created.placement || undefined,
              size: created.size || undefined,
              concept: created.concept || undefined,
            },
            studio
          );
          const logPayload = buildNotificationLogPayload("confirmed", notifResult);
          const { data: withLog } = await supabaseAdmin
            .from("bookings")
            .update({ notification_log: logPayload })
            .eq("id", created.id)
            .select("*")
            .single();
          if (withLog) {
            created = withLog;
            createdRows[0] = withLog;
          }
        } catch (emailErr) {
          console.error("Manual booking confirmation email failed:", emailErr);
        }
      }

      return NextResponse.json({
        success: true,
        booking: mapBookingRow(created),
        bookings: createdRows.map(mapBookingRow),
      });
    }

    if (!id) {
      return NextResponse.json({ error: "Booking ID is required" }, { status: 400 });
    }

    // Fetch existing booking once for ownership / 404 checks
    const { data: booking, error: fetchErr } = await supabaseAdmin
      .from("bookings")
      .select("*")
      .eq("id", id)
      .single();

    if (fetchErr || !booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    // ─── 2. UPDATE BOOKING DETAILS (Admins, Managers, and Owning Artist) ───
    if (action === "update_details") {
      if (isArtist && !isBookingOwnedByArtist(booking, auth.staff)) {
        return NextResponse.json(
          { error: "Forbidden. You can only edit bookings assigned or attributed to you." },
          { status: 403 }
        );
      }

      const clientName =
        typeof body.clientName === "string" ? body.clientName.trim() : "";
      const clientPhone =
        typeof body.clientPhone === "string" ? body.clientPhone.trim() : "";
      const clientEmail =
        typeof body.clientEmail === "string" ? body.clientEmail.trim() : "";
      const requestedDate =
        typeof body.requestedDate === "string" ? body.requestedDate.trim() : "";
      const requestedTimeSlot =
        typeof body.requestedTimeSlot === "string" ? body.requestedTimeSlot.trim() : "";
      const preferredArtist =
        typeof body.preferredArtist === "string" ? body.preferredArtist.trim() : "";
      const placement =
        typeof body.placement === "string" ? body.placement.trim() : "";
      const size = typeof body.size === "string" ? body.size.trim() : "";
      const concept = typeof body.concept === "string" ? body.concept.trim() : "";
      const adminNotes =
        typeof body.adminNotes === "string" ? body.adminNotes.trim() : "";

      if (!clientName) {
        return NextResponse.json({ error: "Client name is required" }, { status: 400 });
      }

      if (!DATE_REGEX.test(requestedDate)) {
        return NextResponse.json(
          { error: "Valid session date (YYYY-MM-DD) is required" },
          { status: 400 }
        );
      }

      if (!requestedTimeSlot) {
        return NextResponse.json(
          { error: "Session time slot is required" },
          { status: 400 }
        );
      }

      const updateData: Database["public"]["Tables"]["bookings"]["Update"] = {
        client_name: clientName,
        client_phone: clientPhone || null,
        client_email: clientEmail || null,
        requested_date: requestedDate,
        requested_time_slot: requestedTimeSlot,
        placement: placement || null,
        size: size || null,
        concept: concept || null,
        admin_notes: adminNotes,
      };

      if (!isArtist && preferredArtist) {
        updateData.preferred_artist = preferredArtist;
      }

      if (!isArtist) {
        Object.assign(updateData, extractPaymentFields(body));
      }

      const { data: updated, error } = await supabaseAdmin
        .from("bookings")
        .update(updateData)
        .eq("id", id)
        .select("*")
        .single();

      if (error || !updated) {
        throw new Error(error?.message || "Failed to update booking");
      }

      // Auto-send "Session Rescheduled" email if requested by Admin/Manager on a confirmed booking
      let finalRow = updated;
      let notifResult: Awaited<ReturnType<typeof dispatchNotification>> | null = null;
      const shouldNotifyReschedule =
        !isArtist &&
        body.notifyClient === true &&
        updated.status === "confirmed" &&
        Boolean(updated.client_email && EMAIL_REGEX.test(updated.client_email));

      if (shouldNotifyReschedule) {
        try {
          const settings = await getSiteSettings();
          const studio = {
            studioName: settings?.studioName,
            phone: settings?.phone,
            email: settings?.email,
            address: settings?.address,
            googleMapsUrl: settings?.googleMapsUrl,
          };
          notifResult = await dispatchNotification(
            "rescheduled",
            {
              bookingRef: updated.booking_ref,
              clientName: updated.client_name,
              clientEmail: updated.client_email || undefined,
              clientPhone: updated.client_phone || undefined,
              requestedDate: updated.requested_date,
              requestedTimeSlot: updated.requested_time_slot,
              preferredArtist: updated.preferred_artist || undefined,
              placement: updated.placement || undefined,
              size: updated.size || undefined,
              concept: updated.concept || undefined,
            },
            studio
          );
          const logPayload = buildNotificationLogPayload("rescheduled", notifResult);
          const { data: withLog } = await supabaseAdmin
            .from("bookings")
            .update({ notification_log: logPayload })
            .eq("id", id)
            .select("*")
            .single();
          if (withLog) finalRow = withLog;
        } catch (emailErr) {
          console.error("Reschedule notification failed:", emailErr);
        }
      }

      return NextResponse.json({
        success: true,
        message: "Booking details updated successfully",
        booking: mapBookingRow(finalRow),
        notification: notifResult,
      });
    }

    // ─── 3. PREVIEW NOTIFICATION (Dry-run only — NEVER sends live email!) ──
    if (action === "preview_notification") {
      if (isArtist && !isBookingOwnedByArtist(booking, auth.staff)) {
        return NextResponse.json(
          { error: "Forbidden. You can only preview notifications for your own bookings." },
          { status: 403 }
        );
      }

      const settings = await getSiteSettings();
      const studio = {
        studioName: settings?.studioName,
        phone: settings?.phone,
        email: settings?.email,
        address: settings?.address,
        googleMapsUrl: settings?.googleMapsUrl,
      };

      const targetEvent: BookingEmailEvent =
        body.event === "cancelled"
          ? "cancelled"
          : body.event === "completed"
          ? "completed"
          : body.event === "received"
          ? "received"
          : "confirmed";

      const notif = await dispatchNotification(
        targetEvent,
        {
          bookingRef: booking.booking_ref,
          clientName: booking.client_name,
          clientEmail: booking.client_email || undefined,
          clientPhone: booking.client_phone || undefined,
          requestedDate: booking.requested_date,
          requestedTimeSlot: booking.requested_time_slot,
          preferredArtist: booking.preferred_artist || undefined,
          placement: booking.placement || undefined,
          size: booking.size || undefined,
          concept: booking.concept || undefined,
        },
        studio,
        { dryRun: true }
      );

      return NextResponse.json({ success: true, preview: notif });
    }

    // ─── ADMIN & MANAGER ONLY OPERATIONS BELOW ─────────────────────────────
    if (isArtist) {
      return NextResponse.json(
        {
          error:
            "Forbidden. Booking approvals, cancellations, archiving, and deletions are restricted to studio admins and managers.",
        },
        { status: 403 }
      );
    }

    // 3b. Manual 1-Click Send / Resend Email Notification
    if (action === "send_notification") {
      if (!booking.client_email || !EMAIL_REGEX.test(booking.client_email)) {
        return NextResponse.json(
          { error: "This booking does not have a valid client email address on file." },
          { status: 400 }
        );
      }

      const settings = await getSiteSettings();
      const studio = {
        studioName: settings?.studioName,
        phone: settings?.phone,
        email: settings?.email,
        address: settings?.address,
        googleMapsUrl: settings?.googleMapsUrl,
      };

      const defaultEvent: BookingEmailEvent =
        booking.status === "confirmed"
          ? "confirmed"
          : booking.status === "completed"
          ? "completed"
          : booking.status === "cancelled"
          ? "cancelled"
          : "received";

      const targetEvent: BookingEmailEvent =
        body.event === "confirmed" ||
        body.event === "completed" ||
        body.event === "cancelled" ||
        body.event === "received"
          ? body.event
          : defaultEvent;

      const notifResult = await dispatchNotification(
        targetEvent,
        {
          bookingRef: booking.booking_ref,
          clientName: booking.client_name,
          clientEmail: booking.client_email,
          clientPhone: booking.client_phone || undefined,
          requestedDate: booking.requested_date,
          requestedTimeSlot: booking.requested_time_slot,
          preferredArtist: booking.preferred_artist || undefined,
          placement: booking.placement || undefined,
          size: booking.size || undefined,
          concept: booking.concept || undefined,
        },
        studio
      );

      const logPayload = buildNotificationLogPayload(targetEvent, notifResult);
      const { data: updated, error: updateErr } = await supabaseAdmin
        .from("bookings")
        .update({ notification_log: logPayload })
        .eq("id", id)
        .select("*")
        .single();

      if (updateErr) throw new Error(updateErr.message);

      return NextResponse.json({
        success: true,
        notification: notifResult,
        booking: updated ? mapBookingRow(updated) : mapBookingRow(booking),
      });
    }

    // 4. Delete Action (Admin only — managers cannot permanently erase records)
    if (action === "delete") {
      if (auth.staff.role !== "admin") {
        return NextResponse.json(
          { error: "Forbidden. Only Studio Admins can permanently delete bookings." },
          { status: 403 }
        );
      }
      const { error } = await supabaseAdmin.from("bookings").delete().eq("id", id);
      if (error) throw new Error(error.message);

      if (booking.reference_image_url) {
        await deleteSupabaseStorageUrl(booking.reference_image_url);
      }

      return NextResponse.json({ success: true, message: "Booking permanently deleted" });
    }

    // 5. Archive Action
    if (action === "archive") {
      const { error } = await supabaseAdmin
        .from("bookings")
        .update({ is_archived: true, archived_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw new Error(error.message);
      return NextResponse.json({ success: true, message: "Booking moved to archive" });
    }

    // 6. Restore Action
    if (action === "restore" || action === "unarchive") {
      const { error } = await supabaseAdmin
        .from("bookings")
        .update({ is_archived: false, archived_at: null })
        .eq("id", id);
      if (error) throw new Error(error.message);
      return NextResponse.json({ success: true, message: "Booking restored from archive" });
    }

    // 7. Update Admin Notes
    if (action === "update_notes") {
      const notes = typeof body.notes === "string" ? body.notes.trim() : "";
      const { error } = await supabaseAdmin
        .from("bookings")
        .update({ admin_notes: notes })
        .eq("id", id);
      if (error) throw new Error(error.message);
      return NextResponse.json({ success: true });
    }

    // 8. Update Status
    const rawStatus = typeof body.status === "string" ? body.status : "";
    if (!(VALID_STATUSES as readonly string[]).includes(rawStatus)) {
      return NextResponse.json({ error: "Invalid booking status" }, { status: 400 });
    }
    const status = rawStatus as BookingStatus;

    const settings = await getSiteSettings();
    const studio = {
      studioName: settings?.studioName,
      phone: settings?.phone,
      email: settings?.email,
      address: settings?.address,
      googleMapsUrl: settings?.googleMapsUrl,
    };

    const patchData: Database["public"]["Tables"]["bookings"]["Update"] = { status };
    let notifResult: Awaited<ReturnType<typeof dispatchNotification>> | null = null;

    if (status === "confirmed") {
      patchData.confirmed_at = new Date().toISOString();

      // Support atomic schedule assignment when confirming (Date, Time Slot, Artist, Admin Notes)
      const assignedDate =
        typeof body.requestedDate === "string" && DATE_REGEX.test(body.requestedDate.trim())
          ? body.requestedDate.trim()
          : booking.requested_date;
      const assignedSlot =
        typeof body.requestedTimeSlot === "string" && body.requestedTimeSlot.trim()
          ? body.requestedTimeSlot.trim()
          : booking.requested_time_slot;
      const assignedArtist =
        typeof body.preferredArtist === "string" && body.preferredArtist.trim()
          ? body.preferredArtist.trim()
          : booking.preferred_artist || undefined;
      const assignedNotes =
        typeof body.adminNotes === "string" ? body.adminNotes.trim() : undefined;

      patchData.requested_date = assignedDate;
      patchData.requested_time_slot = assignedSlot;
      if (assignedArtist) {
        patchData.preferred_artist = assignedArtist;
      }
      if (assignedNotes !== undefined) {
        patchData.admin_notes = assignedNotes;
      }
      Object.assign(patchData, extractPaymentFields(body));

      notifResult = await dispatchNotification(
        "confirmed",
        {
          bookingRef: booking.booking_ref,
          clientName: booking.client_name,
          clientEmail: booking.client_email || undefined,
          clientPhone: booking.client_phone || undefined,
          requestedDate: assignedDate,
          requestedTimeSlot: assignedSlot,
          preferredArtist: assignedArtist,
          placement: booking.placement || undefined,
          size: booking.size || undefined,
          concept: booking.concept || undefined,
        },
        studio
      );

      patchData.notification_log = buildNotificationLogPayload("confirmed", notifResult);
    } else if (status === "completed") {
      Object.assign(patchData, extractPaymentFields(body));
      if (typeof body.adminNotes === "string") {
        patchData.admin_notes = body.adminNotes.trim();
      }
      notifResult = await dispatchNotification(
        "completed",
        {
          bookingRef: booking.booking_ref,
          clientName: booking.client_name,
          clientEmail: booking.client_email || undefined,
          clientPhone: booking.client_phone || undefined,
          requestedDate: booking.requested_date,
          requestedTimeSlot: booking.requested_time_slot,
          preferredArtist: booking.preferred_artist || undefined,
          placement: booking.placement || undefined,
          size: booking.size || undefined,
          concept: booking.concept || undefined,
        },
        studio
      );

      patchData.notification_log = buildNotificationLogPayload("completed", notifResult);
    } else if (status === "cancelled") {
      notifResult = await dispatchNotification(
        "cancelled",
        {
          bookingRef: booking.booking_ref,
          clientName: booking.client_name,
          clientEmail: booking.client_email || undefined,
          clientPhone: booking.client_phone || undefined,
          requestedDate: booking.requested_date,
          requestedTimeSlot: booking.requested_time_slot,
          preferredArtist: booking.preferred_artist || undefined,
        },
        studio
      );

      patchData.notification_log = buildNotificationLogPayload("cancelled", notifResult);
    }

    const { data: updatedRow, error: updateErr } = await supabaseAdmin
      .from("bookings")
      .update(patchData)
      .eq("id", id)
      .select("*")
      .single();

    if (updateErr) throw new Error(updateErr.message);

    return NextResponse.json({
      success: true,
      status,
      notification: notifResult,
      booking: updatedRow ? mapBookingRow(updatedRow) : undefined,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Operation failed";
    console.error("Error in admin bookings API:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
