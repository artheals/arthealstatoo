import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getClientIp, checkRateLimit, slotQueryLimiter } from "@/lib/ratelimit";
import {
  getStudioDateString,
  getDayOfWeekForDate,
  generateStudioSlots,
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
    const date = searchParams.get("date"); // YYYY-MM-DD

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        { error: "Valid date query parameter in YYYY-MM-DD format required" },
        { status: 400 }
      );
    }

    // 1. Check if date is in the past (in Kathmandu studio local time)
    const today = getStudioDateString(0);
    if (date < today) {
      return NextResponse.json({
        date,
        isClosed: true,
        isPast: true,
        reason: "Selected date is in the past",
        slots: [],
      });
    }

    // 2. Fetch studio schedule & active bookings via server-only admin client
    // (Allows `bookings` table to stay locked down against anon SELECT queries)
    const [settingsRes, bookingsRes] = await Promise.all([
      supabaseAdmin.from("site_settings").select("*").limit(1).maybeSingle(),
      supabaseAdmin
        .from("bookings")
        .select("requested_time_slot, status")
        .eq("requested_date", date)
        .in("status", ["pending", "confirmed"])
        .eq("is_archived", false),
    ]);

    const settings = settingsRes.data;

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

    // 3. Calculate time slots with shared generator (preserves buffer_minutes === 0)
    const maxCapacity = Math.max(1, settings?.max_bookings_per_slot ?? 2);
    const baseSlots = generateStudioSlots({
      openTime: settings?.open_time,
      closeTime: settings?.close_time,
      slotDuration: settings?.slot_duration,
      bufferMinutes: settings?.buffer_minutes,
    });

    const bookingCountsBySlot: Record<string, number> = {};
    for (const b of bookingsRes.data || []) {
      const slot = b.requested_time_slot;
      bookingCountsBySlot[slot] = (bookingCountsBySlot[slot] || 0) + 1;
    }

    const generatedSlots = baseSlots.map((slot) => {
      const bookedCount = bookingCountsBySlot[slot.label] || 0;
      return {
        ...slot,
        available: bookedCount < maxCapacity,
        capacity: maxCapacity,
        bookedCount,
      };
    });

    return NextResponse.json({
      date,
      dayOfWeek,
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
