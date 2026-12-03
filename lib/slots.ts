/**
 * Shared studio slot & Nepal timezone helpers.
 * Single source of truth used by `/api/booking/available-slots`, `/api/booking/create`,
 * `ManualBookingModal`, `EditBookingModal`, and `/inquire`.
 */

export const STUDIO_TIMEZONE = "Asia/Kathmandu";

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
}

export function formatMinutesTo12H(totalMinutes: number): string {
  const hours24 = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const minuteStr = minutes < 10 ? `0${minutes}` : `${minutes}`;
  return `${hours12}:${minuteStr} ${period}`;
}

export function parseTimeToMinutes(timeStr: string | null | undefined, defaultMinutes: number): number {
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
 * Returns YYYY-MM-DD in Kathmandu local time (`Asia/Kathmandu`, UTC+05:45).
 */
export function getStudioDateString(offsetDays = 0): string {
  const now = new Date();
  // Format today's date in studio timezone first, then shift in UTC calendar days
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
  const maxIterations = 48; // Defensive upper bound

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
    });
    cursor = slotEnd + bufferMinutes;
  }

  return slots;
}

export const DEFAULT_STUDIO_SLOTS: string[] = generateStudioSlots().map((s) => s.label);
