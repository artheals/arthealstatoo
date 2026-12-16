import crypto from "crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  dispatchNotification,
  dispatchStudioAlertEmail,
} from "@/lib/notifications";
import { getClientIp, checkRateLimit, bookingCreationLimiter } from "@/lib/ratelimit";
import {
  getStudioDateString,
  getStudioCurrentMinutes,
  getDayOfWeekForDate,
  generateStudioSlots,
  isSpecificArtistPreference,
  normalizeArtistKey,
  isUnassignedTimeSlot,
  MAX_ADVANCE_BOOKING_DAYS,
  SAME_DAY_LEAD_MINUTES,
} from "@/lib/slots";
import { validateImageFile } from "@/lib/upload";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`booking:${ip}`, bookingCreationLimiter);

    if (!rl.success) {
      return NextResponse.json(
        {
          error: `Too many booking requests from your network. Please wait ${rl.reset} seconds before submitting again.`,
        },
        { status: 429 }
      );
    }

    const contentType = req.headers.get("content-type") || "";
    let name = "";
    let email = "";
    let phone = "";
    let requestedDate = "";
    let requestedTimeSlot = "";
    let artist = "Any Resident";
    let placement = "";
    let size = "";
    let concept = "";
    let healthNotes = "";
    let referenceFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      name = ((formData.get("name") as string) || "").trim();
      email = ((formData.get("email") as string) || "").trim();
      phone = ((formData.get("phone") as string) || "").trim();
      requestedDate = ((formData.get("date") as string) || "").trim();
      requestedTimeSlot = ((formData.get("slot") as string) || "").trim();
      artist = ((formData.get("artist") as string) || "").trim() || "Any Resident";
      placement = ((formData.get("placement") as string) || "").trim();
      size = ((formData.get("size") as string) || "").trim();
      concept = ((formData.get("concept") as string) || "").trim();
      healthNotes = ((formData.get("healthNotes") as string) || "").trim();
      const rawFile = formData.get("referenceImage");
      referenceFile = rawFile instanceof File ? rawFile : null;
    } else {
      const json = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      name = typeof json.name === "string" ? json.name.trim() : "";
      email = typeof json.email === "string" ? json.email.trim() : "";
      phone = typeof json.phone === "string" ? json.phone.trim() : "";
      requestedDate = typeof json.date === "string" ? json.date.trim() : "";
      requestedTimeSlot = typeof json.slot === "string" ? json.slot.trim() : "";
      artist =
        typeof json.artist === "string" && json.artist.trim()
          ? json.artist.trim()
          : "Any Resident";
      placement = typeof json.placement === "string" ? json.placement.trim() : "";
      size = typeof json.size === "string" ? json.size.trim() : "";
      concept = typeof json.concept === "string" ? json.concept.trim() : "";
      healthNotes =
        typeof json.healthNotes === "string" ? json.healthNotes.trim() : "";
    }

    // 1. Validate inputs
    if (!name || !email) {
      return NextResponse.json(
        { error: "Full Name and Email are required." },
        { status: 400 }
      );
    }

    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    if (!requestedDate || !DATE_REGEX.test(requestedDate)) {
      return NextResponse.json(
        { error: "Valid appointment date (YYYY-MM-DD) is required." },
        { status: 400 }
      );
    }

    if (!requestedTimeSlot) {
      requestedTimeSlot = "Flexible (Studio Assigned)";
    }

    const today = getStudioDateString(0);
    const maxBookingDate = getStudioDateString(MAX_ADVANCE_BOOKING_DAYS);
    if (requestedDate < today) {
      return NextResponse.json(
        { error: "Selected appointment date is in the past. Please choose a future date." },
        { status: 400 }
      );
    }

    if (requestedDate > maxBookingDate) {
      return NextResponse.json(
        {
          error: `Online bookings are open up to ${MAX_ADVANCE_BOOKING_DAYS} days in advance. Please contact us on WhatsApp for dates further ahead.`,
        },
        { status: 400 }
      );
    }

    // 2. Validate studio open schedule, approved calendar blocks (studio + per-artist), valid slot, same-day cutoff & capacity
    const [settingsRes, existingRes, dayBlocksRes] = await Promise.all([
      supabaseAdmin.from("site_settings").select("*").limit(1).maybeSingle(),
      supabaseAdmin
        .from("bookings")
        .select("id, requested_time_slot, preferred_artist, status")
        .eq("requested_date", requestedDate)
        .in("status", ["pending", "hold", "confirmed"])
        .eq("is_archived", false),
      supabaseAdmin
        .from("calendar_blocks")
        .select("scope, artist_name, title, block_type, approval_status")
        .eq("block_date", requestedDate)
        .in("block_type", ["off", "holiday", "convention"]),
    ]);

    const settings = settingsRes.data;
    const approvedBlocks = (dayBlocksRes.error ? [] : dayBlocksRes.data || []).filter(
      (blk) => !blk.approval_status || blk.approval_status === "approved"
    );
    const studioBlock = approvedBlocks.find(
      (blk) =>
        blk.scope === "studio" &&
        (blk.block_type === "off" || blk.block_type === "holiday")
    );

    if (settings?.is_temporarily_closed) {
      return NextResponse.json(
        {
          error:
            settings.closure_reason ||
            "Studio is temporarily closed for bookings. Please reach out on WhatsApp.",
        },
        { status: 409 }
      );
    }

    if (studioBlock) {
      return NextResponse.json(
        { error: `Studio is closed for ${studioBlock.title} on this date.` },
        { status: 409 }
      );
    }

    if (settings?.blocked_dates && settings.blocked_dates.includes(requestedDate)) {
      return NextResponse.json(
        { error: "Studio is closed for a private event or holiday on this date." },
        { status: 409 }
      );
    }

    const dayOfWeek = getDayOfWeekForDate(requestedDate);
    if (settings?.closed_days && settings.closed_days.includes(dayOfWeek)) {
      return NextResponse.json(
        { error: `Studio is regularly closed on ${dayOfWeek}s.` },
        { status: 409 }
      );
    }

    if (isSpecificArtistPreference(artist)) {
      const targetArtistKey = normalizeArtistKey(artist);
      const artistBlock = approvedBlocks.find(
        (blk) =>
          blk.scope === "artist" &&
          normalizeArtistKey(blk.artist_name) === targetArtistKey
      );
      if (artistBlock) {
        return NextResponse.json(
          {
            error: `${artist} is away on this date (${artistBlock.title}). Please choose another date or select "Any Resident Artist".`,
          },
          { status: 409 }
        );
      }
    }

    // Only enforce fixed clock-slot validation & chair capacity when an explicit time slot is requested.
    // Standard online requests submit a date + time-of-day preference; the studio assigns the exact slot on approval.
    if (!isUnassignedTimeSlot(requestedTimeSlot)) {
      const validSlots = generateStudioSlots({
        openTime: settings?.open_time,
        closeTime: settings?.close_time,
        slotDuration: settings?.slot_duration,
        bufferMinutes: settings?.buffer_minutes,
      });

      const matchedSlot = validSlots.find((s) => s.label === requestedTimeSlot);

      if (validSlots.length > 0 && !matchedSlot) {
        return NextResponse.json(
          { error: "The selected time slot is not valid for this date. Please refresh slots." },
          { status: 400 }
        );
      }

      // Enforce same-day cutoff (Asia/Kathmandu live time + 30-min prep lead buffer)
      if (
        requestedDate === today &&
        matchedSlot &&
        matchedSlot.startMinutes < getStudioCurrentMinutes() + SAME_DAY_LEAD_MINUTES
      ) {
        return NextResponse.json(
          {
            error:
              "This time slot has already passed or starts within 30 minutes. Please pick a later slot or walk in directly.",
          },
          { status: 409 }
        );
      }

      const activeSlotBookings = (existingRes.data || []).filter(
        (b) => b.requested_time_slot === requestedTimeSlot
      );

      // Per-artist conflict guard (prevents double-booking the exact same artist)
      if (isSpecificArtistPreference(artist)) {
        const targetArtistKey = normalizeArtistKey(artist);
        const artistConflict = activeSlotBookings.some(
          (b) => normalizeArtistKey(b.preferred_artist) === targetArtistKey
        );
        if (artistConflict) {
          return NextResponse.json(
            {
              error: `${artist} is already reserved for ${requestedTimeSlot} on ${requestedDate}. Please pick another time slot or select Any Resident Artist.`,
            },
            { status: 409 }
          );
        }
      }

      const maxCapacity = Math.max(1, settings?.max_bookings_per_slot ?? 2);
      if (activeSlotBookings.length >= maxCapacity) {
        return NextResponse.json(
          {
            error:
              "The selected time slot was just booked by another client. Please select another slot.",
          },
          { status: 409 }
        );
      }
    }

    // 3. Validate & upload optional reference image (magic-byte verified, blocks SVG/HTML)
    let referenceImageUrl = "";
    if (referenceFile && referenceFile.size > 0) {
      const validated = await validateImageFile(referenceFile);
      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }

      const fileName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${validated.data.extension}`;

      const { error: uploadError } = await supabaseAdmin.storage
        .from("reference-images")
        .upload(fileName, validated.data.buffer, {
          contentType: validated.data.contentType,
          upsert: false,
        });

      if (uploadError) {
        return NextResponse.json(
          { error: `Could not upload reference image: ${uploadError.message}` },
          { status: 500 }
        );
      }

      const { data: publicUrlData } = supabaseAdmin.storage
        .from("reference-images")
        .getPublicUrl(fileName);
      referenceImageUrl = publicUrlData.publicUrl;
    }

    // 4. Insert booking with high-entropy bookingRef and collision retry
    let bookingRef = "";
    let createdBookingId = "";
    let insertErrorMessage = "Failed to insert booking";

    for (let attempt = 0; attempt < 3; attempt++) {
      const candidateRef = `AH-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      const { data: created, error: insertError } = await supabaseAdmin
        .from("bookings")
        .insert({
          booking_ref: candidateRef,
          client_name: name,
          client_email: email,
          client_phone: phone || null,
          booking_source: "online",
          requested_date: requestedDate,
          requested_time_slot: requestedTimeSlot,
          preferred_artist: artist,
          placement,
          size,
          concept,
          health_notes: healthNotes,
          reference_image_url: referenceImageUrl || null,
          status: "pending",
          is_archived: false,
          submitted_at: new Date().toISOString(),
        })
        .select("id")
        .single();

      if (!insertError && created) {
        bookingRef = candidateRef;
        createdBookingId = created.id;
        break;
      }

      insertErrorMessage = insertError?.message || insertErrorMessage;
      if (insertError?.code !== "23505") {
        break;
      }
    }

    if (!createdBookingId) {
      throw new Error(insertErrorMessage);
    }

    // 5. Dispatch client receipt + studio owner alert email (if Resend configured)
    const bookingNotifData = {
      bookingRef,
      clientName: name,
      clientEmail: email,
      clientPhone: phone,
      requestedDate,
      requestedTimeSlot,
      preferredArtist: artist,
      placement,
      size,
      concept,
      healthNotes,
    };
    const studioNotifInfo = {
      studioName: settings?.studio_name,
      phone: settings?.phone ?? undefined,
      email: settings?.email ?? undefined,
      address: settings?.address ?? undefined,
      googleMapsUrl: settings?.google_maps_url ?? undefined,
    };

    const [notifResult] = await Promise.all([
      dispatchNotification("received", bookingNotifData, studioNotifInfo),
      dispatchStudioAlertEmail(bookingNotifData, studioNotifInfo).catch(() => null),
    ]);

    const notificationPayload = {
      event: "received",
      timestamp: notifResult.timestamp,
      mode: notifResult.mode,
      deliveredLive: notifResult.deliveredLive,
      emailId: notifResult.emailId,
      error: notifResult.deliveryError,
      emailPreview: {
        subject: notifResult.email.subject,
      },
      whatsappPreview: {
        text: notifResult.whatsapp.text,
        link: notifResult.whatsapp.link,
      },
    };

    await supabaseAdmin
      .from("bookings")
      .update({ notification_log: notificationPayload })
      .eq("id", createdBookingId);

    return NextResponse.json({
      success: true,
      bookingId: createdBookingId,
      bookingRef,
      notification: {
        mode: notifResult.mode,
        whatsappLink: notifResult.whatsapp.link,
        whatsappText: notifResult.whatsapp.text,
        emailSubject: notifResult.email.subject,
      },
    });
  } catch (err: unknown) {
    console.error("Error creating booking:", err);
    return NextResponse.json(
      {
        error:
          "Could not create booking request. Please try again or contact us directly on WhatsApp.",
      },
      { status: 500 }
    );
  }
}
