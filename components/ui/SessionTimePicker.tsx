"use client";

import { useMemo } from "react";
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Pencil,
} from "lucide-react";
import {
  STUDIO_DURATION_OPTIONS,
  generateStartTimeOptions,
  buildSlotRangeLabel,
  formatDurationLabel,
  formatMinutesTo12H,
  formatDateLabel,
  parseTimeToMinutes,
  detectSlotConflicts,
  getDaySchedulePreview,
  type SlotConflictBookingLike,
} from "@/lib/slots";

export interface SessionTimePickerProps {
  idPrefix: string;
  mode: "picker" | "custom";
  onModeChange: (mode: "picker" | "custom") => void;
  startMinutes: number;
  onStartMinutesChange: (minutes: number) => void;
  durationMinutes: number;
  onDurationMinutesChange: (minutes: number) => void;
  customText: string;
  onCustomTextChange: (text: string) => void;
  date: string;
  preferredArtist?: string;
  existingBookings?: SlotConflictBookingLike[];
  excludeBookingId?: string;
  openTime?: string | null;
  closeTime?: string | null;
  maxBookingsPerSlot?: number;
  label?: string;
}

export default function SessionTimePicker({
  idPrefix,
  mode,
  onModeChange,
  startMinutes,
  onStartMinutesChange,
  durationMinutes,
  onDurationMinutesChange,
  customText,
  onCustomTextChange,
  date,
  preferredArtist,
  existingBookings = [],
  excludeBookingId,
  openTime = "10:00",
  closeTime = "20:00",
  maxBookingsPerSlot = 2,
  label = "Session Time *",
}: SessionTimePickerProps) {
  const closeMinutes = useMemo(
    () => parseTimeToMinutes(closeTime ?? "20:00", 20 * 60),
    [closeTime]
  );

  const startOptions = useMemo(() => {
    const base = generateStartTimeOptions(openTime, closeTime, 30);
    if (!base.some((o) => o.minutes === startMinutes)) {
      return [...base, { minutes: startMinutes, label: formatMinutesTo12H(startMinutes) }].sort(
        (a, b) => a.minutes - b.minutes
      );
    }
    return base;
  }, [openTime, closeTime, startMinutes]);

  const generatedRangeLabel = useMemo(
    () => buildSlotRangeLabel(startMinutes, durationMinutes),
    [startMinutes, durationMinutes]
  );

  const activeTimeSlot = mode === "custom" ? customText.trim() : generatedRangeLabel;

  const dayPreview = useMemo(
    () =>
      getDaySchedulePreview({
        bookings: existingBookings,
        date,
        preferredArtist,
        excludeBookingId,
      }),
    [existingBookings, date, preferredArtist, excludeBookingId]
  );

  const conflict = useMemo(
    () =>
      detectSlotConflicts({
        bookings: existingBookings,
        date,
        slotLabel: activeTimeSlot,
        preferredArtist,
        maxCapacity: maxBookingsPerSlot,
        excludeBookingId,
      }),
    [
      existingBookings,
      date,
      activeTimeSlot,
      preferredArtist,
      maxBookingsPerSlot,
      excludeBookingId,
    ]
  );

  const overlappingIds = useMemo(
    () => new Set(conflict.slotBookings.map((b) => b._id).filter(Boolean)),
    [conflict.slotBookings]
  );

  const formattedDate = useMemo(
    () => (date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? formatDateLabel(date) : ""),
    [date]
  );

  const isPresetDuration = STUDIO_DURATION_OPTIONS.some(
    (opt) => opt.minutes === durationMinutes
  );

  const extendsPastClose =
    mode === "picker" && startMinutes + durationMinutes > closeMinutes;

  return (
    <div className="space-y-3.5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-white/75 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
          <Clock size={13} className="text-emerald-400" />
          <span>{label}</span>
        </span>

        <button
          type="button"
          onClick={() => {
            if (mode === "picker") {
              if (!customText.trim()) onCustomTextChange(generatedRangeLabel);
              onModeChange("custom");
            } else {
              onModeChange("picker");
            }
          }}
          className="min-h-[34px] px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-white/65 hover:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer"
        >
          {mode === "picker" ? (
            <>
              <Pencil size={11} />
              <span>Type custom time</span>
            </>
          ) : (
            <>
              <Clock size={11} className="text-emerald-400" />
              <span>Use Start Time &amp; Duration</span>
            </>
          )}
        </button>
      </div>

      {/* 1-Line Artist / Studio Schedule Check for This Date */}
      {formattedDate && (
        <div
          className={`rounded-xl px-3.5 py-2.5 border text-xs ${
            dayPreview.items.length === 0
              ? "bg-emerald-500/[0.06] border-emerald-500/25 text-emerald-200"
              : "bg-black/50 border-white/10 text-white/75"
          }`}
        >
          {dayPreview.items.length === 0 ? (
            <div className="flex items-center gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
              <span>
                <strong className="text-emerald-300 font-semibold">
                  {dayPreview.isArtistScoped
                    ? `${dayPreview.artistLabel} is free all day`
                    : "No bookings scheduled yet"}
                </strong>{" "}
                on {formattedDate}
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] text-white/60">
                <Calendar size={12} className="text-emerald-400 shrink-0" />
                <span>
                  <strong className="text-white/90 font-semibold">
                    {dayPreview.artistLabel}
                  </strong>{" "}
                  on {formattedDate} — already booked:
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {dayPreview.items.map((item, idx) => {
                  const isClashing = Boolean(item._id && overlappingIds.has(item._id));
                  return (
                    <span
                      key={item._id || `${item.requestedTimeSlot}-${idx}`}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono border ${
                        isClashing
                          ? "bg-amber-500/20 text-amber-200 border-amber-400/45 font-semibold"
                          : "bg-white/[0.06] text-white/80 border-white/10"
                      }`}
                    >
                      <span>{item.requestedTimeSlot}</span>
                      <span className="font-sans text-white/55">
                        ({item.clientName || item.bookingRef || "Client"}
                        {!dayPreview.isArtistScoped && item.preferredArtist
                          ? ` · ${item.preferredArtist}`
                          : ""}
                        )
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Picker Controls vs Custom Text Input */}
      {mode === "picker" ? (
        <div className="space-y-3.5">
          {/* Start Time */}
          <div className="space-y-1.5">
            <label
              htmlFor={`${idPrefix}-start-time`}
              className="text-white/55 text-[11px] font-medium uppercase tracking-wider block"
            >
              Start Time
            </label>
            <select
              id={`${idPrefix}-start-time`}
              value={startMinutes}
              onChange={(e) => onStartMinutesChange(Number(e.target.value))}
              className="w-full min-h-[44px] bg-black/75 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-white text-sm font-mono focus:outline-none cursor-pointer transition-colors"
            >
              {startOptions.map((opt) => (
                <option
                  key={opt.minutes}
                  value={opt.minutes}
                  className="bg-zinc-950 text-white"
                >
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* How Long (1-Tap Duration Pills) */}
          <div className="space-y-1.5">
            <span className="text-white/55 text-[11px] font-medium uppercase tracking-wider block">
              How Long?
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {STUDIO_DURATION_OPTIONS.map((opt) => {
                const isSelected = durationMinutes === opt.minutes;
                return (
                  <button
                    key={opt.minutes}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onDurationMinutesChange(opt.minutes)}
                    className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-sans font-semibold border transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-emerald-500 text-black border-emerald-400 shadow-md shadow-emerald-500/20"
                        : "bg-black/60 text-white/80 border-white/15 hover:border-white/35 hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {!isPresetDuration && (
              <p className="text-[11px] text-white/45">
                Currently set to{" "}
                <span className="font-mono text-white/80">
                  {formatDurationLabel(durationMinutes)}
                </span>
                . Tap any button above to adjust.
              </p>
            )}
          </div>

          {/* Live Calculated Session Window Readout */}
          <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-white/55">Booked window:</span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-bold text-white text-sm">
                {generatedRangeLabel}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px]">
                {formatDurationLabel(durationMinutes)}
              </span>
            </div>
          </div>

          {extendsPastClose && (
            <p className="text-[11px] text-amber-300/80 flex items-center gap-1.5">
              <AlertTriangle size={12} className="shrink-0" />
              <span>
                Note: This session ends after regular studio closing time (
                {formatMinutesTo12H(closeMinutes)}).
              </span>
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          <label
            htmlFor={`${idPrefix}-custom-time`}
            className="text-white/55 text-[11px] font-medium uppercase tracking-wider block"
          >
            Custom Session Time
          </label>
          <input
            id={`${idPrefix}-custom-time`}
            type="text"
            required
            placeholder="e.g. 2:00 PM – 5:30 PM"
            value={customText}
            onChange={(e) => onCustomTextChange(e.target.value)}
            className="w-full min-h-[44px] bg-black/75 border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-white text-xs font-mono placeholder:text-white/25 focus:outline-none"
          />
          <p className="text-[11px] text-white/40">
            Use a format like <span className="font-mono text-white/65">2:00 PM – 5:30 PM</span> so
            calendar invites set the exact length automatically, or click{" "}
            <strong className="text-white/70">Use Start Time &amp; Duration</strong> above.
          </p>
        </div>
      )}

      {/* Live Real Time-Range Overlap Warning (Non-blocking) */}
      {conflict.hasConflict && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-200 text-xs flex items-start gap-2.5"
        >
          <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1 leading-relaxed">
            {conflict.artistConflicts.length > 0 && (
              <p>
                <strong className="text-amber-300 font-semibold">Time Overlap:</strong>{" "}
                {preferredArtist} is already booked{" "}
                {conflict.artistConflicts
                  .map(
                    (c) =>
                      `${c.requestedTimeSlot || "at this time"} (${
                        c.clientName || c.bookingRef || "Client"
                      })`
                  )
                  .join(", ")}
                .
              </p>
            )}
            {conflict.isStudioFull && conflict.artistConflicts.length === 0 && (
              <p>
                <strong className="text-amber-300 font-semibold">Busy Studio Time:</strong>{" "}
                {conflict.totalInSlot} other session{conflict.totalInSlot > 1 ? "s" : ""} already
                overlap {activeTimeSlot} on {formattedDate || date}.
              </p>
            )}
            <p className="text-[11px] text-amber-200/75">
              Choose a different start time above, or continue anyway if you&apos;re intentionally
              overlapping.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
