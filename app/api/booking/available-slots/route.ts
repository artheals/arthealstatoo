import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getClientIp, checkRateLimit, slotQueryLimiter } from "@/lib/ratelimit";
import {
  getStudioDateString,
  getStudioCurrentMinutes,
  getDayOfWeekForDate,
  generateStudioSlots,
  isSpecificArtistPreference,
  normalizeArtistKey,
  MAX_ADVANCE_BOOKING_DAYS,
  SAME_DAY_LEAD_MINUTES,
} from "@/lib/slots";

export async function GET(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`slots:${ip}`, slotQueryLimiter);

    if (!rl.success) {
      return NextResponse.json(
        { error: "Too many calendar requests. Please wait a moment." },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(req.url);
    const date = (searchParams.get("date") || "").trim(); // YYYY-MM-DD
    const requestedArtist = (searchParams.get("artist") || "").trim();

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        { error: "Valid date query parameter in YYYY-MM-DD format required" },
        { status: 400 }
      );
    }

    // 1. Check past dates & 90-day advance booking window (in Kathmandu local time)
    const today = getStudioDateString(0);
    const maxBookingDate = getStudioDateString(MAX_ADVANCE_BOOKING_DAYS);

    if (date < today) {
      return NextResponse.json({
        date,
        isClosed: true,
        isPast: true,
        reason: "Selected date is in the past",
        slots: [],
      });
    }

    if (date > maxBookingDate) {
      return NextResponse.json({
        date,
        isClosed: true,
        reason: `Online bookings are open up to ${MAX_ADVANCE_BOOKING_DAYS} days in advance. Reach out on WhatsApp for future dates.`,
        slots: [],
      });
    }

    // 2. Fetch studio schedule, approved calendar blocks (studio + per-artist) & active bookings
    const [settingsRes, bookingsRes, dayBlocksRes] = await Promise.all([
      supabaseAdmin.from("site_settings").select("*").limit(1).maybeSingle(),
      supabaseAdmin
        .from("bookings")
        .select("requested_time_slot, preferred_artist, status")
        .eq("requested_date", date)
        .in("status", ["pending", "hold", "confirmed"])
        .eq("is_archived", false),
      supabaseAdmin
        .from("calendar_blocks")
        .select("scope, artist_name, title, block_type, approval_status")
        .eq("block_date", date)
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
      return NextResponse.json({
        date,
        isClosed: true,
        reason:
          settings.closure_reason ||
          "Studio is temporarily closed for renovation/ceremony",
        slots: [],
      });
    }

    if (studioBlock) {
      return NextResponse.json({
        date,
        isClosed: true,
        reason: `Studio is closed for ${studioBlock.title}`,
        slots: [],
      });
    }

    if (settings?.blocked_dates && settings.blocked_dates.includes(date)) {
      return NextResponse.json({
        date,
        isClosed: true,
        reason: "Studio is closed for a private event or festival on this date",
        slots: [],
      });
    }

    const dayOfWeek = getDayOfWeekForDate(date);
    if (settings?.closed_days && settings.closed_days.includes(dayOfWeek)) {
      return NextResponse.json({
        date,
        isClosed: true,
        reason: `Studio is regularly closed on ${dayOfWeek}s`,
        slots: [],
      });
    }

    // 3. Calculate time slots with live same-day Kathmandu cutoff & per-artist conflict check
    const maxCapacity = Math.max(1, settings?.max_bookings_per_slot ?? 2);
    const baseSlots = generateStudioSlots({
      openTime: settings?.open_time,
      closeTime: settings?.close_time,
      slotDuration: settings?.slot_duration,
      bufferMinutes: settings?.buffer_minutes,
    });

    const isToday = date === today;
    const cutoffMinutes = isToday ? getStudioCurrentMinutes() + SAME_DAY_LEAD_MINUTES : -1;
    const filterBySpecificArtist = isSpecificArtistPreference(requestedArtist);
    const targetArtistKey = normalizeArtistKey(requestedArtist);

    if (filterBySpecificArtist) {
      const artistBlock = approvedBlocks.find(
        (blk) =>
          blk.scope === "artist" &&
          normalizeArtistKey(blk.artist_name) === targetArtistKey
      );
      if (artistBlock) {
        return NextResponse.json({
          date,
          dayOfWeek,
          artist: requestedArtist,
          isClosed: true,
          artistUnavailable: true,
          reason: `${requestedArtist} is away on this date (${artistBlock.title}). Please choose another date or select "Any Resident Artist".`,
          slots: [],
        });
      }
    }

    const bookingCountsBySlot: Record<string, number> = {};
    const artistBookedSlots = new Set<string>();

    for (const b of bookingsRes.data || []) {
      const slotLabel = b.requested_time_slot;
      bookingCountsBySlot[slotLabel] = (bookingCountsBySlot[slotLabel] || 0) + 1;

      if (
        filterBySpecificArtist &&
        normalizeArtistKey(b.preferred_artist) === targetArtistKey
      ) {
        artistBookedSlots.add(slotLabel);
      }
    }

    const generatedSlots = baseSlots.map((slot) => {
      const bookedCount = bookingCountsBySlot[slot.label] || 0;
      const isPastSlot = isToday && slot.startMinutes < cutoffMinutes;
      const artistBooked = artistBookedSlots.has(slot.label);
      const studioFull = bookedCount >= maxCapacity;

      let unavailableReason: "passed" | "artist_booked" | "studio_full" | null = null;
      if (isPastSlot) unavailableReason = "passed";
      else if (artistBooked) unavailableReason = "artist_booked";
      else if (studioFull) unavailableReason = "studio_full";

      return {
        ...slot,
        available: !isPastSlot && !artistBooked && !studioFull,
        capacity: maxCapacity,
        bookedCount,
        remainingChairs: Math.max(0, maxCapacity - bookedCount),
        artistBooked,
        isPastSlot,
        unavailableReason,
      };
    });

    return NextResponse.json({
      date,
      dayOfWeek,
      artist: filterBySpecificArtist ? requestedArtist : "Any Resident",
      isClosed: false,
      slots: generatedSlots,
      studioHours: `${settings?.open_time || "10:00"} – ${settings?.close_time || "20:00"}`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("Error computing available slots:", err);
    return NextResponse.json(
      { error: "Internal error calculating available slots", details: message },
      { status: 500 }
    );
  }
}
