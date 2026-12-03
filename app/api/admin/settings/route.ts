import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/requireStaff";
import type { Database } from "@/types/supabase";

export async function POST(req: Request) {
  const auth = await requireStaff(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as Record<string, unknown>;

    const rawSlotDuration =
      typeof body.slotDuration === "number" ? body.slotDuration : 120;
    const rawBufferMinutes =
      typeof body.bufferMinutes === "number" ? body.bufferMinutes : 30;
    const rawMaxBookings =
      typeof body.maxBookingsPerSlot === "number" ? body.maxBookingsPerSlot : 2;

    const updateData: Database["public"]["Tables"]["site_settings"]["Insert"] = {
      studio_name:
        typeof body.studioName === "string" && body.studioName.trim()
          ? body.studioName.trim()
          : "Art Heals Tattoo Studio",
      tagline: typeof body.tagline === "string" ? body.tagline.trim() : "",
      phone: typeof body.phone === "string" ? body.phone.trim() : "",
      email: typeof body.email === "string" ? body.email.trim() : "",
      address: typeof body.address === "string" ? body.address.trim() : "",
      google_maps_url:
        typeof body.googleMapsUrl === "string" ? body.googleMapsUrl.trim() : "",
      hours: typeof body.hours === "string" ? body.hours.trim() : "",
      open_time:
        typeof body.openTime === "string" && body.openTime.trim()
          ? body.openTime.trim()
          : "10:00",
      close_time:
        typeof body.closeTime === "string" && body.closeTime.trim()
          ? body.closeTime.trim()
          : "20:00",
      is_temporarily_closed: Boolean(body.isTemporarilyClosed),
      closure_reason:
        typeof body.closureReason === "string" ? body.closureReason.trim() : "",
      closed_days: Array.isArray(body.closedDays)
        ? body.closedDays.filter((d): d is string => typeof d === "string")
        : [],
      slot_duration: Math.max(15, Math.min(rawSlotDuration, 720)),
      buffer_minutes: Math.max(0, Math.min(rawBufferMinutes, 240)),
      max_bookings_per_slot: Math.max(1, Math.min(rawMaxBookings, 20)),
      blocked_dates: Array.isArray(body.blockedDates)
        ? body.blockedDates.filter(
            (d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)
          )
        : [],
      instagram: typeof body.instagram === "string" ? body.instagram.trim() : "",
      facebook: typeof body.facebook === "string" ? body.facebook.trim() : "",
      updated_at: new Date().toISOString(),
    };

    const { data: existing } = await supabaseAdmin
      .from("site_settings")
      .select("id")
      .limit(1)
      .maybeSingle();

    if (existing) {
      const { error } = await supabaseAdmin
        .from("site_settings")
        .update(updateData)
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from("site_settings").insert(updateData);
      if (error) throw new Error(error.message);
    }

    revalidatePath("/");
    revalidatePath("/studio");
    revalidatePath("/artists");
    revalidatePath("/gallery");
    revalidatePath("/aftercare");
    revalidatePath("/healing-projects");

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to save settings";
    console.error("Error saving site settings in Supabase:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
