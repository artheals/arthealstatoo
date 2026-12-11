"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  CheckCircle2,
  Calendar,
  Clock,
  AlertTriangle,
  AlertCircle,
  User,
  RefreshCw,
} from "lucide-react";
import type { Booking } from "@/lib/supabase/queries";
import {
  DEFAULT_STUDIO_SLOTS,
  getStudioDateString,
  detectSlotConflicts,
  parseSlotRangeMinutes,
  isUnassignedTimeSlot,
  formatTimeSlotDisplay,
} from "@/lib/slots";

export interface ConfirmBookingSchedulePayload {
  id: string;
  requestedDate: string;
  requestedTimeSlot: string;
  preferredArtist: string;
  adminNotes: string;
}

interface ConfirmBookingModalProps {
  isOpen: boolean;
  booking: Booking | null;
  onClose: () => void;
  onConfirm: (payload: ConfirmBookingSchedulePayload) => Promise<void>;
  slotOptions?: string[];
  artists?: { id: string; name: string }[];
  existingBookings?: Booking[];
  maxBookingsPerSlot?: number;
}

function pickInitialPresetSlot(booking: Booking, slots: string[]): { slot: string; isCustom: boolean; customVal: string } {
  const raw = (booking.requestedTimeSlot || "").trim();
  const fallback = slots[0] || "10:00 AM – 12:00 PM";

  // If booking already has an explicit clock slot (not Flexible / Preferred:)
  if (raw && !isUnassignedTimeSlot(raw)) {
    if (slots.includes(raw)) {
      return { slot: raw, isCustom: false, customVal: "" };
    }
    return { slot: fallback, isCustom: true, customVal: raw };
  }

  // Match client's time-of-day hint to the closest studio preset
  const lower = raw.toLowerCase();
  if (lower.includes("morning")) {
    const match = slots.find((s) => {
      const m = parseSlotRangeMinutes(s)?.startMinutes;
      return m !== undefined && m < 13 * 60;
    });
    return { slot: match || fallback, isCustom: false, customVal: "" };
  }
  if (lower.includes("afternoon")) {
    const match = slots.find((s) => {
      const m = parseSlotRangeMinutes(s)?.startMinutes;
      return m !== undefined && m >= 13 * 60 && m < 17 * 60;
    });
    return { slot: match || fallback, isCustom: false, customVal: "" };
  }
  if (lower.includes("evening")) {
    const match = slots.find((s) => {
      const m = parseSlotRangeMinutes(s)?.startMinutes;
      return m !== undefined && m >= 17 * 60;
    });
    return { slot: match || slots[slots.length - 1] || fallback, isCustom: false, customVal: "" };
  }

  return { slot: fallback, isCustom: false, customVal: "" };
}

export default function ConfirmBookingModal({
  isOpen,
  booking,
  onClose,
  onConfirm,
  slotOptions,
  artists = [],
  existingBookings = [],
  maxBookingsPerSlot = 2,
}: ConfirmBookingModalProps) {
  const slots =
    slotOptions && slotOptions.length > 0 ? slotOptions : DEFAULT_STUDIO_SLOTS;

  const [requestedDate, setRequestedDate] = useState("");
  const [selectedSlot, setSelectedSlot] = useState(slots[0] || "10:00 AM – 12:00 PM");
  const [isCustomSlot, setIsCustomSlot] = useState(false);
  const [customSlot, setCustomSlot] = useState("");
  const [preferredArtist, setPreferredArtist] = useState("Any Available Artist");
  const [adminNotes, setAdminNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const uniqueArtistNames = useMemo(() => {
    const names = Array.from(
      new Map(
        artists
          .filter((a) => a.name?.trim())
          .map((a) => [a.name.trim().toLowerCase(), a.name.trim()])
      ).values()
    );
    const current = booking?.preferredArtist?.trim();
    if (
      current &&
      current !== "Any Available Artist" &&
      current !== "Any Resident" &&
      current !== "Guest Artist" &&
      !names.some((n) => n.toLowerCase() === current.toLowerCase())
    ) {
      names.unshift(current);
    }
    return names;
  }, [artists, booking?.preferredArtist]);

  useEffect(() => {
    if (!booking || !isOpen) return;
    setRequestedDate(booking.requestedDate || getStudioDateString(0));
    const initial = pickInitialPresetSlot(booking, slots);
    setSelectedSlot(initial.slot);
    setIsCustomSlot(initial.isCustom);
    setCustomSlot(initial.customVal);
    setPreferredArtist(booking.preferredArtist || "Any Available Artist");
    setAdminNotes(booking.adminNotes || "");
    setError(null);
    setSubmitting(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, submitting]);

  const activeTimeSlot = isCustomSlot ? customSlot.trim() : selectedSlot;

  const conflict = useMemo(
    () =>
      detectSlotConflicts({
        bookings: existingBookings,
        date: requestedDate,
        slotLabel: activeTimeSlot,
        preferredArtist,
        maxCapacity: maxBookingsPerSlot,
        excludeBookingId: booking?._id,
      }),
    [
      existingBookings,
      requestedDate,
      activeTimeSlot,
      preferredArtist,
      maxBookingsPerSlot,
      booking?._id,
    ]
  );

  // Per-slot occupancy badges for the quick 1-tap preset grid
  const presetAvailability = useMemo(
    () =>
      slots.map((slotLabel) => ({
        label: slotLabel,
        summary: detectSlotConflicts({
          bookings: existingBookings,
          date: requestedDate,
          slotLabel,
          preferredArtist,
          maxCapacity: maxBookingsPerSlot,
          excludeBookingId: booking?._id,
        }),
      })),
    [slots, existingBookings, requestedDate, preferredArtist, maxBookingsPerSlot, booking?._id]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;

    if (!requestedDate || !/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
      setError("Please select a valid session date.");
      return;
    }
    if (!activeTimeSlot) {
      setError("Please choose a preset slot or enter a custom session time.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onConfirm({
        id: booking._id,
        requestedDate,
        requestedTimeSlot: activeTimeSlot,
        preferredArtist,
        adminNotes: adminNotes.trim(),
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not confirm booking.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && booking && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto"
          onClick={() => {
            if (!submitting) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 15 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-schedule-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0c0d12] border border-white/15 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl my-8 flex flex-col max-h-[92vh]"
          >
            {/* Header */}
            <div className="p-6 md:p-7 border-b border-white/10 flex items-center justify-between bg-zinc-950/70">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
                  <CheckCircle2 size={18} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="confirm-schedule-modal-title"
                      className="text-xl md:text-2xl font-serif text-white"
                    >
                      Assign Time &amp; Confirm
                    </h2>
                    {booking.bookingRef && (
                      <span className="font-mono text-xs uppercase bg-white/10 text-white/75 px-2 py-0.5 rounded-md border border-white/10">
                        {booking.bookingRef}
                      </span>
                    )}
                  </div>
                  <p className="text-white/45 text-xs font-sans mt-0.5">
                    Set the exact studio time slot for {booking.clientName} before sending confirmation.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                aria-label="Close modal"
                className="text-white/40 hover:text-white p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="p-6 md:p-7 overflow-y-auto space-y-5 text-sm font-sans flex-1"
            >
              {error && (
                <div
                  role="alert"
                  className="bg-rose-500/10 border border-rose-500/30 text-rose-300 px-4 py-3 rounded-2xl text-xs flex items-center gap-2.5"
                >
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Client Request Snapshot */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-serif text-lg text-white">{booking.clientName}</span>
                  <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-mono uppercase tracking-wider">
                    Client Preference: {formatTimeSlotDisplay(booking.requestedTimeSlot)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-white/60">
                  {booking.placement && <span>Placement: <strong className="text-white/90">{booking.placement}</strong></span>}
                  {booking.size && <span>Size: <strong className="text-white/90">{booking.size}</strong></span>}
                </div>
                {booking.concept && (
                  <p className="text-white/65 italic line-clamp-2 pt-1 border-t border-white/5">
                    &ldquo;{booking.concept}&rdquo;
                  </p>
                )}
              </div>

              {/* Date + Assigned Artist */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="confirm-session-date"
                    className="text-white/60 text-xs font-medium flex items-center gap-1.5"
                  >
                    <Calendar size={13} className="text-emerald-400" />
                    <span>Confirmed Session Date *</span>
                  </label>
                  <input
                    id="confirm-session-date"
                    type="date"
                    required
                    value={requestedDate}
                    onChange={(e) => setRequestedDate(e.target.value)}
                    className="w-full min-h-[42px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none [color-scheme:dark]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="confirm-assigned-artist"
                    className="text-white/60 text-xs font-medium flex items-center gap-1.5"
                  >
                    <User size={13} className="text-emerald-400" />
                    <span>Assigned Resident Master</span>
                  </label>
                  <select
                    id="confirm-assigned-artist"
                    value={preferredArtist}
                    onChange={(e) => setPreferredArtist(e.target.value)}
                    className="w-full min-h-[42px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none cursor-pointer"
                  >
                    <option value="Any Available Artist" className="bg-zinc-950">
                      Any Available Resident Master
                    </option>
                    {uniqueArtistNames.map((name) => (
                      <option key={name} value={name} className="bg-zinc-950">
                        {name}
                      </option>
                    ))}
                    <option value="Guest Artist" className="bg-zinc-950">
                      Visiting Guest Artist
                    </option>
                  </select>
                </div>
              </div>

              {/* Exact Time Slot Assignment (1-Tap Presets OR Custom Duration) */}
              <div className="p-4 rounded-2xl bg-zinc-900/50 border border-white/10 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-white/75 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
                    <Clock size={13} className="text-emerald-400" />
                    <span>Assign Exact Time Slot *</span>
                  </span>

                  <div className="inline-flex items-center p-0.5 rounded-lg bg-black/60 border border-white/10 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setIsCustomSlot(false)}
                      className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                        !isCustomSlot
                          ? "bg-white text-black font-semibold"
                          : "text-white/55 hover:text-white"
                      }`}
                    >
                      Studio Slots
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomSlot(true);
                        if (!customSlot) setCustomSlot(selectedSlot);
                      }}
                      className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                        isCustomSlot
                          ? "bg-white text-black font-semibold"
                          : "text-white/55 hover:text-white"
                      }`}
                    >
                      Custom Duration
                    </button>
                  </div>
                </div>

                {!isCustomSlot ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {presetAvailability.map(({ label, summary }) => {
                      const isPicked = selectedSlot === label;
                      const artistBusy = summary.artistConflicts.length > 0;
                      const full = summary.isStudioFull;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => setSelectedSlot(label)}
                          className={`min-h-[46px] px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            isPicked
                              ? "bg-emerald-500 text-black border-emerald-400 font-bold shadow-md"
                              : artistBusy || full
                              ? "bg-amber-500/5 border-amber-500/30 text-white/80 hover:border-amber-400/60"
                              : "bg-black/60 border-white/15 text-white/85 hover:border-white/40"
                          }`}
                        >
                          <span className="text-xs font-mono">{label}</span>
                          <span
                            className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full ${
                              isPicked
                                ? "bg-black/20 text-black font-bold"
                                : artistBusy
                                ? "bg-amber-500/20 text-amber-300"
                                : full
                                ? "bg-rose-500/20 text-rose-300"
                                : "bg-white/10 text-emerald-300"
                            }`}
                          >
                            {artistBusy
                              ? "Artist Busy"
                              : `${summary.totalInSlot}/${summary.maxCapacity}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      required
                      placeholder="e.g. 12:30 PM – 4:30 PM (4-hour session)"
                      value={customSlot}
                      onChange={(e) => setCustomSlot(e.target.value)}
                      className="w-full min-h-[42px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2 text-white text-xs font-mono placeholder:text-white/25 focus:outline-none"
                    />
                    <p className="text-[11px] text-white/40">
                      Use format like <span className="font-mono text-white/65">1:00 PM – 5:00 PM</span> so the client&apos;s Google Calendar link sets the exact duration automatically.
                    </p>
                  </div>
                )}

                {/* Live Schedule / Artist Conflict Warning */}
                {conflict.hasConflict && (
                  <div
                    role="status"
                    className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-2.5"
                  >
                    <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 leading-relaxed">
                      {conflict.artistConflicts.length > 0 && (
                        <p>
                          <strong className="text-amber-300 font-semibold">Artist Conflict:</strong>{" "}
                          {preferredArtist} already has {conflict.artistConflicts.length} active booking
                          {conflict.artistConflicts.length > 1 ? "s" : ""} in this slot (
                          {conflict.artistConflicts
                            .map((c) => c.clientName || c.bookingRef || "Client")
                            .join(", ")}
                          ).
                        </p>
                      )}
                      {conflict.isStudioFull && (
                        <p>
                          <strong className="text-amber-300 font-semibold">Chair Capacity Full:</strong>{" "}
                          {conflict.totalInSlot}/{conflict.maxCapacity} chairs are already booked on{" "}
                          {requestedDate} ({activeTimeSlot}).
                        </p>
                      )}
                      <p className="text-[11px] text-amber-200/70">
                        You can pick another slot above or confirm anyway to override.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Studio Note */}
              <div className="space-y-1.5">
                <label
                  htmlFor="confirm-admin-notes"
                  className="text-white/60 text-xs font-medium block"
                >
                  Internal Studio Note (Optional)
                </label>
                <input
                  id="confirm-admin-notes"
                  type="text"
                  placeholder="e.g. Allocated 3 hours for forearm realism, deposit discussed on WhatsApp"
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  className="w-full min-h-[42px] bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white placeholder:text-white/25 text-xs focus:outline-none"
                />
              </div>

              {/* Footer Actions */}
              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="min-h-[42px] px-5 py-2.5 rounded-xl border border-white/10 text-white/60 hover:text-white hover:bg-white/5 text-xs font-sans uppercase tracking-wider cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[42px] bg-emerald-500 hover:bg-emerald-400 text-black font-sans text-xs font-bold uppercase tracking-wider px-6 py-2.5 rounded-xl transition-colors shadow-lg shadow-emerald-500/20 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Confirming &amp; Sending...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={14} />
                      <span>Confirm &amp; Send Email</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
