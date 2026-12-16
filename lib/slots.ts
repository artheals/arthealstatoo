/**
 * Shared studio slot, Nepal timezone, and calendar export helpers.
 * Single source of truth used by `/api/booking/available-slots`, `/api/booking/create`,
 * `ManualBookingModal`, `EditBookingModal`, and `/inquire`.
 */

export const STUDIO_TIMEZONE = "Asia/Kathmandu";
export const STUDIO_UTC_OFFSET_MINUTES = 5 * 60 + 45; // UTC+05:45 (Nepal Standard Time, no DST)
export const MAX_ADVANCE_BOOKING_DAYS = 90;
export const SAME_DAY_LEAD_MINUTES = 30;

export const TIME_PREFERENCE_OPTIONS = [
  { id: "Flexible (Studio Assigned)", label: "Any Time", sublabel: "Fastest confirmation" },
  { id: "Preferred: Morning", label: "Morning", sublabel: "10 AM – 1 PM" },
  { id: "Preferred: Afternoon", label: "Afternoon", sublabel: "1 PM – 5 PM" },
  { id: "Preferred: Evening", label: "Evening", sublabel: "5 PM – 8 PM" },
] as const;

export function isUnassignedTimeSlot(slot?: string | null): boolean {
  if (!slot) return true;
  const norm = slot.trim().toLowerCase();
  if (!norm) return true;
  return (
    norm.startsWith("preferred:") ||
    norm.startsWith("flexible") ||
    norm.includes("to be confirmed") ||
    norm.includes("studio assigned")
  );
}

export function formatTimeSlotDisplay(slot?: string | null): string {
  if (!slot || !slot.trim()) return "To be assigned by studio";
  const raw = slot.trim();
  const lower = raw.toLowerCase();
  if (lower.startsWith("flexible") || lower.includes("studio assigned") || lower.includes("to be confirmed")) {
    return "Any Time (Studio will assign exact time)";
  }
  if (lower.startsWith("preferred:")) {
    const windowLabel = raw.replace(/^preferred:\s*/i, "").trim();
    return `${windowLabel} (Exact time confirmed by studio)`;
  }
  return raw;
}

export interface StudioSlotConfig {
  openTime?: string | null;
  closeTime?: string | null;
  slotDuration?: number | null;
  bufferMinutes?: number | null;
}

export interface GeneratedSlot {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
}

export function formatMinutesTo12H(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hours24 = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const minuteStr = minutes < 10 ? `0${minutes}` : `${minutes}`;
  return `${hours12}:${minuteStr} ${period}`;
}

export const STUDIO_DURATION_OPTIONS = [
  { minutes: 60, label: "1 hr" },
  { minutes: 120, label: "2 hrs" },
  { minutes: 180, label: "3 hrs" },
  { minutes: 240, label: "4 hrs" },
  { minutes: 300, label: "5 hrs" },
  { minutes: 360, label: "Full Day" },
] as const;

export interface StartTimeOption {
  minutes: number;
  label: string;
}

/**
 * Generates clean 30-minute start time options across the studio's operating hours.
 */
export function generateStartTimeOptions(
  openTime?: string | null,
  closeTime?: string | null,
  stepMinutes = 30
): StartTimeOption[] {
  const openMinutes = parseTimeToMinutes(openTime ?? "10:00", 10 * 60);
  const closeMinutes = parseTimeToMinutes(closeTime ?? "20:00", 20 * 60);
  const safeStep = Math.max(15, Math.min(stepMinutes, 60));
  const lastStart = Math.max(openMinutes, closeMinutes - safeStep);

  const options: StartTimeOption[] = [];
  for (let m = openMinutes; m <= lastStart && options.length < 48; m += safeStep) {
    options.push({ minutes: m, label: formatMinutesTo12H(m) });
  }
  return options;
}

/**
 * Formats a start time (minutes from midnight) + duration (minutes) into the canonical
 * studio range label e.g. "2:00 PM – 5:00 PM".
 */
export function buildSlotRangeLabel(startMinutes: number, durationMinutes: number): string {
  const safeDuration = Math.max(15, Math.min(durationMinutes, 720));
  return `${formatMinutesTo12H(startMinutes)} – ${formatMinutesTo12H(startMinutes + safeDuration)}`;
}

/**
 * Human-readable duration label e.g. "1 hr", "1.5 hrs", "3 hrs", "6 hrs (Full Day)".
 */
export function formatDurationLabel(durationMinutes: number): string {
  if (durationMinutes < 60) return `${durationMinutes} mins`;
  const hours = durationMinutes / 60;
  const formatted = Number.isInteger(hours) ? `${hours}` : `${Number(hours.toFixed(1))}`;
  const unit = hours === 1 ? "hr" : "hrs";
  return durationMinutes === 360 ? `${formatted} ${unit} (Full Day)` : `${formatted} ${unit}`;
}

export function doTimeRangesOverlap(
  a: { startMinutes: number; endMinutes: number },
  b: { startMinutes: number; endMinutes: number }
): boolean {
  return a.startMinutes < b.endMinutes && b.startMinutes < a.endMinutes;
}

/**
 * Suggests the best initial Start Time + Duration for a booking based on its existing slot,
 * client time-of-day hint ("Preferred: Afternoon"), and tattoo size ("Large", "Full Day").
 */
export function suggestStartAndDuration(params: {
  existingSlot?: string | null;
  size?: string | null;
  openTime?: string | null;
  closeTime?: string | null;
  preserveNonRangeAsCustom?: boolean;
}): {
  mode: "picker" | "custom";
  startMinutes: number;
  durationMinutes: number;
  customText: string;
} {
  const openMinutes = parseTimeToMinutes(params.openTime ?? "10:00", 10 * 60);
  const closeMinutes = parseTimeToMinutes(params.closeTime ?? "20:00", 20 * 60);
  const maxStart = Math.max(openMinutes, closeMinutes - 60);
  const clampStart = (m: number) => Math.max(openMinutes, Math.min(m, maxStart));

  const raw = (params.existingSlot || "").trim();
  const parsed = raw ? parseSlotRangeMinutes(raw) : null;

  if (parsed && parsed.endMinutes > parsed.startMinutes) {
    const dur = parsed.endMinutes - parsed.startMinutes;
    if (dur >= 15 && dur <= 720) {
      return {
        mode: "picker",
        startMinutes: parsed.startMinutes,
        durationMinutes: dur,
        customText: raw,
      };
    }
  }

  // Derive smart fallback start time from client preference hint
  const lowerSlot = raw.toLowerCase();
  let suggestedStart = clampStart(Math.max(openMinutes, 11 * 60));
  if (lowerSlot.includes("morning")) {
    suggestedStart = clampStart(Math.max(openMinutes, 11 * 60));
  } else if (lowerSlot.includes("afternoon")) {
    suggestedStart = clampStart(14 * 60);
  } else if (lowerSlot.includes("evening")) {
    suggestedStart = clampStart(17 * 60);
  }

  // Derive smart fallback duration from tattoo size hint
  const lowerSize = (params.size || "").toLowerCase();
  let suggestedDuration = 120;
  if (lowerSize.includes("full day") || lowerSize.includes("sleeve")) {
    suggestedDuration = 360;
  } else if (lowerSize.includes("large")) {
    suggestedDuration = 180;
  } else if (lowerSize.includes("small")) {
    suggestedDuration = 60;
  }

  // Preserve non-range strings (e.g. "Immediate Walk-in (Live Session)" or unassigned notes in Edit modal)
  if (raw && (params.preserveNonRangeAsCustom || !isUnassignedTimeSlot(raw))) {
    return {
      mode: "custom",
      startMinutes: suggestedStart,
      durationMinutes: suggestedDuration,
      customText: raw,
    };
  }

  return {
    mode: "picker",
    startMinutes: suggestedStart,
    durationMinutes: suggestedDuration,
    customText: "",
  };
}

export function parseTimeToMinutes(
  timeStr: string | null | undefined,
  defaultMinutes: number
): number {
  if (!timeStr) return defaultMinutes;
  const parts = timeStr.split(":");
  if (parts.length < 2) return defaultMinutes;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return defaultMinutes;
  }
  return h * 60 + m;
}

/**
 * Returns current time of day in minutes since midnight in Kathmandu local time (`Asia/Kathmandu`).
 */
export function getStudioCurrentMinutes(now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: STUDIO_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

/**
 * Returns YYYY-MM-DD in Kathmandu local time (`Asia/Kathmandu`, UTC+05:45).
 */
export function getStudioDateString(offsetDays = 0): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: STUDIO_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = Number(parts.find((p) => p.type === "year")?.value ?? now.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === "month")?.value ?? now.getUTCMonth() + 1);
  const day = Number(parts.find((p) => p.type === "day")?.value ?? now.getUTCDate());

  const utcDate = new Date(Date.UTC(year, month - 1, day + offsetDays));
  const y = utcDate.getUTCFullYear();
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utcDate.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Timezone-safe weekday name ("Monday".."Sunday") for a YYYY-MM-DD string.
 */
export function getDayOfWeekForDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utcNoon = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone: "UTC",
  }).format(utcNoon);
}

/**
 * Formats a YYYY-MM-DD date string safely without timezone off-by-one shifts.
 */
export function formatDateLabel(
  dateStr: string,
  options: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }
): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utcNoon = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
  return new Intl.DateTimeFormat("en-US", {
    ...options,
    timeZone: "UTC",
  }).format(utcNoon);
}

/**
 * Returns true if the booking targets a specific named resident/guest artist rather than "Any Resident".
 */
export function isSpecificArtistPreference(artist?: string | null): boolean {
  if (!artist) return false;
  const norm = artist.trim().toLowerCase();
  if (!norm) return false;
  return !(
    norm === "any" ||
    norm === "any resident" ||
    norm === "any resident artist" ||
    norm === "any resident master" ||
    norm === "any studio artist" ||
    norm === "any available artist" ||
    norm === "any available resident artist" ||
    norm === "any available resident master" ||
    norm === "any available studio artist" ||
    norm === "guest artist"
  );
}

export function normalizeArtistKey(artist?: string | null): string {
  return (artist || "").replace(/^master\s+/i, "").trim().toLowerCase();
}

/**
 * Parses a slot label like "10:00 AM – 12:00 PM" into minutes from midnight.
 */
export function parseSlotRangeMinutes(
  label: string
): { startMinutes: number; endMinutes: number } | null {
  const match = label.match(
    /(\d{1,2}):(\d{2})\s*(AM|PM)\s*[–-]\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i
  );
  if (!match) return null;

  const toMins = (hStr: string, mStr: string, period: string) => {
    let h = parseInt(hStr, 10) % 12;
    if (period.toUpperCase() === "PM") h += 12;
    return h * 60 + parseInt(mStr, 10);
  };

  return {
    startMinutes: toMins(match[1], match[2], match[3]),
    endMinutes: toMins(match[4], match[5], match[6]),
  };
}

/**
 * Generates deterministic studio time slots matching `/api/booking/available-slots`.
 * Guards against zero/negative durations to prevent infinite loops and preserves `bufferMinutes === 0`.
 */
export function generateStudioSlots(config: StudioSlotConfig = {}): GeneratedSlot[] {
  const openMinutes = parseTimeToMinutes(config.openTime ?? "10:00", 10 * 60);
  const closeMinutes = parseTimeToMinutes(config.closeTime ?? "20:00", 20 * 60);
  const rawDuration = typeof config.slotDuration === "number" ? config.slotDuration : 120;
  const rawBuffer = typeof config.bufferMinutes === "number" ? config.bufferMinutes : 30;

  const slotDuration = Math.max(15, Math.min(rawDuration, 720));
  const bufferMinutes = Math.max(0, Math.min(rawBuffer, 240));

  if (closeMinutes <= openMinutes || openMinutes + slotDuration > closeMinutes) {
    return [];
  }

  const slots: GeneratedSlot[] = [];
  let cursor = openMinutes;
  const maxIterations = 48;

  while (cursor + slotDuration <= closeMinutes && slots.length < maxIterations) {
    const slotStart = cursor;
    const slotEnd = cursor + slotDuration;
    const startTime = formatMinutesTo12H(slotStart);
    const endTime = formatMinutesTo12H(slotEnd);
    slots.push({
      id: `slot-${slotStart}`,
      label: `${startTime} – ${endTime}`,
      startTime,
      endTime,
      startMinutes: slotStart,
      endMinutes: slotEnd,
    });
    cursor = slotEnd + bufferMinutes;
  }

  return slots;
}

export const DEFAULT_STUDIO_SLOTS: string[] = generateStudioSlots().map((s) => s.label);

/**
 * Builds UTC timestamps (`YYYYMMDDTHHMMSSZ`), Google Calendar link, and RFC-5545 `.ics` file
 * for a Kathmandu-timezone studio appointment.
 */
export function buildBookingCalendarData(params: {
  bookingRef: string;
  date: string; // YYYY-MM-DD
  slotLabel: string;
  artist: string;
  studioName: string;
  address: string;
  placement?: string;
}) {
  const [y, m, d] = params.date.split("-").map(Number);
  const parsedRange = parseSlotRangeMinutes(params.slotLabel) ?? {
    startMinutes: 10 * 60,
    endMinutes: 12 * 60,
  };

  // Convert Asia/Kathmandu local minutes to exact UTC timestamps
  const startUtcMs =
    Date.UTC(y, (m || 1) - 1, d || 1, 0, parsedRange.startMinutes - STUDIO_UTC_OFFSET_MINUTES);
  const endUtcMs =
    Date.UTC(y, (m || 1) - 1, d || 1, 0, parsedRange.endMinutes - STUDIO_UTC_OFFSET_MINUTES);

  const fmtUtc = (ms: number) =>
    new Date(ms)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");

  const startStamp = fmtUtc(startUtcMs);
  const endStamp = fmtUtc(endUtcMs);
  const nowStamp = fmtUtc(Date.now());

  const title = `Tattoo Session — ${params.studioName}`;
  const detailsLines = [
    `Booking Reference: ${params.bookingRef}`,
    `Artist: ${params.artist}`,
    params.placement ? `Placement: ${params.placement}` : null,
    `Time (Kathmandu): ${params.slotLabel}`,
    "",
    "Pre-session reminder: arrive 15 mins early, eat a full meal beforehand, hydrate well, and avoid alcohol 48 hours prior.",
  ].filter((line): line is string => line !== null);
  const detailsText = detailsLines.join("\n");

  const googleCalendarUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
    title
  )}&dates=${startStamp}/${endStamp}&details=${encodeURIComponent(
    detailsText
  )}&location=${encodeURIComponent(params.address)}`;

  const escapeIcs = (str: string) =>
    str
      .replace(/\\/g, "\\\\")
      .replace(/\n/g, "\\n")
      .replace(/,/g, "\\,")
      .replace(/;/g, "\\;");

  const icsContent = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Art Heals Tattoo Studio//Booking Engine//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${params.bookingRef}@arthealstattoo.com`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${startStamp}`,
    `DTEND:${endStamp}`,
    `SUMMARY:${escapeIcs(title)}`,
    `DESCRIPTION:${escapeIcs(detailsText)}`,
    `LOCATION:${escapeIcs(params.address)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  return {
    googleCalendarUrl,
    icsContent,
    icsFilename: `art-heals-${params.bookingRef.toLowerCase()}.ics`,
  };
}

/**
 * Timezone-safe date offset helper for YYYY-MM-DD strings (no local TZ off-by-one).
 */
export function shiftDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utcDate = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + deltaDays));
  const ny = utcDate.getUTCFullYear();
  const nm = String(utcDate.getUTCMonth() + 1).padStart(2, "0");
  const nd = String(utcDate.getUTCDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}

export interface SlotConflictBookingLike {
  _id?: string;
  clientName?: string;
  bookingRef?: string;
  requestedDate?: string;
  requestedTimeSlot?: string;
  preferredArtist?: string;
  status?: string;
  isArchived?: boolean;
}

export interface SlotConflictSummary {
  totalInSlot: number;
  maxCapacity: number;
  isStudioFull: boolean;
  artistConflicts: SlotConflictBookingLike[];
  slotBookings: SlotConflictBookingLike[];
  hasConflict: boolean;
}

/**
 * Checks whether placing a booking into `date` + `slotLabel` (optionally with a specific artist)
 * overlaps with active (non-archived, pending/confirmed) studio bookings.
 * Uses real time-range overlap (`startA < endB && startB < endA`) whenever both slots parse
 * as clock ranges, and falls back to exact text match for custom labels.
 */
export function detectSlotConflicts(params: {
  bookings: SlotConflictBookingLike[];
  date: string;
  slotLabel: string;
  preferredArtist?: string;
  maxCapacity?: number;
  excludeBookingId?: string;
}): SlotConflictSummary {
  const maxCapacity = Math.max(1, params.maxCapacity ?? 2);
  const targetSlot = params.slotLabel.trim();

  if (!params.date || !targetSlot || isUnassignedTimeSlot(targetSlot)) {
    return {
      totalInSlot: 0,
      maxCapacity,
      isStudioFull: false,
      artistConflicts: [],
      slotBookings: [],
      hasConflict: false,
    };
  }

  const targetRange = parseSlotRangeMinutes(targetSlot);
  const hasValidTargetRange = Boolean(
    targetRange && targetRange.endMinutes > targetRange.startMinutes
  );

  const slotBookings = params.bookings.filter((b) => {
    if (params.excludeBookingId && b._id === params.excludeBookingId) return false;
    if (b.isArchived === true) return false;
    if (b.status === "cancelled" || b.status === "completed") return false;
    if (b.requestedDate !== params.date) return false;

    const existingSlot = (b.requestedTimeSlot || "").trim();
    if (!existingSlot || isUnassignedTimeSlot(existingSlot)) return false;

    const existingRange = parseSlotRangeMinutes(existingSlot);
    if (
      hasValidTargetRange &&
      targetRange &&
      existingRange &&
      existingRange.endMinutes > existingRange.startMinutes
    ) {
      return doTimeRangesOverlap(targetRange, existingRange);
    }

    return existingSlot.toLowerCase() === targetSlot.toLowerCase();
  });

  const isStudioFull = slotBookings.length >= maxCapacity;

  let artistConflicts: SlotConflictBookingLike[] = [];
  if (isSpecificArtistPreference(params.preferredArtist)) {
    const targetArtistKey = normalizeArtistKey(params.preferredArtist);
    artistConflicts = slotBookings.filter(
      (b) => normalizeArtistKey(b.preferredArtist) === targetArtistKey
    );
  }

  return {
    totalInSlot: slotBookings.length,
    maxCapacity,
    isStudioFull,
    artistConflicts,
    slotBookings,
    hasConflict: isStudioFull || artistConflicts.length > 0,
  };
}

/**
 * Returns chronologically sorted active assigned bookings for a date,
 * scoped to `preferredArtist` when a specific artist is selected (or full studio otherwise).
 */
export function getDaySchedulePreview(params: {
  bookings: SlotConflictBookingLike[];
  date: string;
  preferredArtist?: string;
  excludeBookingId?: string;
}): {
  isArtistScoped: boolean;
  artistLabel: string;
  items: SlotConflictBookingLike[];
} {
  const isArtistScoped = isSpecificArtistPreference(params.preferredArtist);
  const artistLabel = isArtistScoped ? (params.preferredArtist || "").trim() : "Studio";
  const targetArtistKey = isArtistScoped ? normalizeArtistKey(params.preferredArtist) : "";

  if (!params.date) {
    return { isArtistScoped, artistLabel, items: [] };
  }

  const items = params.bookings
    .filter((b) => {
      if (params.excludeBookingId && b._id === params.excludeBookingId) return false;
      if (b.isArchived === true) return false;
      if (b.status === "cancelled" || b.status === "completed") return false;
      if (b.requestedDate !== params.date) return false;
      const slot = (b.requestedTimeSlot || "").trim();
      if (!slot || isUnassignedTimeSlot(slot)) return false;
      if (isArtistScoped && normalizeArtistKey(b.preferredArtist) !== targetArtistKey) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const startA = parseSlotRangeMinutes(a.requestedTimeSlot || "")?.startMinutes ?? 9999;
      const startB = parseSlotRangeMinutes(b.requestedTimeSlot || "")?.startMinutes ?? 9999;
      return startA - startB;
    });

  return { isArtistScoped, artistLabel, items };
}
