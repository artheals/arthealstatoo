"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  UserPlus,
  Clock,
  Calendar,
  Check,
  AlertCircle,
  Sparkles,
  ShieldAlert,
} from "lucide-react";
import type { Booking } from "@/lib/supabase/queries";
import {
  getStudioDateString,
  buildSlotRangeLabel,
  suggestStartAndDuration,
} from "@/lib/slots";
import SessionTimePicker from "@/components/ui/SessionTimePicker";

interface ManualBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (booking: Booking) => void;
  artists?: { id: string; name: string }[];
  slotOptions?: string[];
  openTime?: string;
  closeTime?: string;
  initialDate?: string;
  initialSlot?: string;
  existingBookings?: Booking[];
  maxBookingsPerSlot?: number;
  currentUser?: {
    id?: string;
    name: string;
    email: string;
    role: "admin" | "artist" | "manager";
  } | null;
}

const PLACEMENT_PILLS = [
  "Inner Forearm",
  "Outer Arm",
  "Calf",
  "Ribs",
  "Back",
  "Hand",
  "Neck",
  "Chest",
];

const SIZE_PILLS = [
  "Small (<10cm)",
  "Medium (10-15cm)",
  "Large (15-20cm)",
  "Full Day / Sleeve",
];

export default function ManualBookingModal({
  isOpen,
  onClose,
  onSuccess,
  artists = [],
  openTime = "10:00",
  closeTime = "20:00",
  initialDate,
  initialSlot,
  existingBookings = [],
  maxBookingsPerSlot = 2,
  currentUser = null,
}: ManualBookingModalProps) {
  const isArtist = currentUser?.role === "artist";

  // Form State (Admin front-desk defaults straight to walk-in; Artist auto-tags as dm)
  const source: "walk-in" | "dm" = isArtist ? "dm" : "walk-in";
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [requestedDate, setRequestedDate] = useState(() => getStudioDateString(0));

  // Time Selection (Immediate Walk-in vs Scheduled Start Time + Duration)
  const [slotType, setSlotType] = useState<"immediate" | "scheduled">(
    isArtist ? "scheduled" : "immediate"
  );
  const [timeMode, setTimeMode] = useState<"picker" | "custom">("picker");
  const [startMinutes, setStartMinutes] = useState(11 * 60);
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [customSlot, setCustomSlot] = useState("");

  // Tattoo Specs & Attribution
  const [preferredArtist, setPreferredArtist] = useState(
    isArtist ? currentUser?.name || "Any Available Artist" : "Any Available Artist"
  );
  const [referredByName, setReferredByName] = useState(currentUser?.name || "");
  const [referredByEmail, setReferredByEmail] = useState(currentUser?.email || "");
  const [placement, setPlacement] = useState("");
  const [size, setSize] = useState("");
  const [concept, setConcept] = useState("");
  const [status, setStatus] = useState<"confirmed" | "completed" | "pending">(
    isArtist ? "pending" : "confirmed"
  );
  const [adminNotes, setAdminNotes] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset form state every time the modal opens, prefill changes, or user role changes
  useEffect(() => {
    if (!isOpen) return;

    const artistMode = currentUser?.role === "artist";
    const hasPrefillSlot = Boolean(initialSlot && initialSlot.trim());
    const hasFutureDatePrefill = Boolean(
      initialDate && initialDate !== getStudioDateString(0)
    );
    setClientName("");
    setClientPhone("");
    setClientEmail("");
    setRequestedDate(initialDate || getStudioDateString(0));
    setSlotType(
      artistMode || hasPrefillSlot || hasFutureDatePrefill ? "scheduled" : "immediate"
    );

    const initial = suggestStartAndDuration({
      existingSlot: initialSlot,
      openTime,
      closeTime,
      preserveNonRangeAsCustom: true,
    });
    setTimeMode(initial.mode);
    setStartMinutes(initial.startMinutes);
    setDurationMinutes(initial.durationMinutes);
    setCustomSlot(initial.customText);

    setPreferredArtist(
      artistMode ? currentUser?.name || "Any Available Artist" : "Any Available Artist"
    );
    setReferredByName(currentUser?.name || "");
    setReferredByEmail(currentUser?.email || "");
    setPlacement("");
    setSize("");
    setConcept("");
    setStatus(artistMode ? "pending" : "confirmed");
    setAdminNotes("");
    setError(null);
  }, [
    isOpen,
    initialDate,
    initialSlot,
    openTime,
    closeTime,
    currentUser?.id,
    currentUser?.role,
    currentUser?.name,
    currentUser?.email,
  ]);

  // Body scroll lock & Escape dismissal
  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Deduplicate artist options cleanly
  const uniqueArtistNames = Array.from(
    new Map(
      artists
        .filter((a) => a.name?.trim())
        .map((a) => [a.name.trim().toLowerCase(), a.name.trim()])
    ).values()
  );

  // Ensure the artist's own name is selectable even if not yet linked to a public Artist row
  if (
    isArtist &&
    currentUser?.name &&
    !uniqueArtistNames.some(
      (n) => n.toLowerCase() === currentUser.name.trim().toLowerCase()
    )
  ) {
    uniqueArtistNames.unshift(currentUser.name.trim());
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) {
      setError("Please provide the client's name.");
      return;
    }

    if (!requestedDate) {
      setError("Please select a valid session date.");
      return;
    }

    const scheduledTimeSlot =
      timeMode === "custom"
        ? customSlot.trim()
        : buildSlotRangeLabel(startMinutes, durationMinutes);

    if (slotType === "scheduled" && !scheduledTimeSlot) {
      setError("Please select a start time and duration.");
      return;
    }

    setError(null);
    setLoading(true);

    const timeSlot =
      slotType === "immediate"
        ? "Immediate Walk-in (Live Session)"
        : scheduledTimeSlot;

    try {
      const res = await fetch("/api/admin/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          clientEmail: clientEmail.trim(),
          bookingSource: source,
          requestedDate,
          requestedTimeSlot: timeSlot,
          preferredArtist,
          placement: placement.trim(),
          size: size.trim(),
          concept: concept.trim(),
          status: isArtist ? "pending" : status,
          adminNotes: adminNotes.trim(),
          referredByName: referredByName?.trim() || currentUser?.name || null,
          referredByEmail:
            referredByEmail?.trim()?.toLowerCase() ||
            currentUser?.email?.toLowerCase() ||
            null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to create reservation");
      }

      onSuccess(data.booking);
      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "An error occurred while saving.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 15 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="manual-booking-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0c0d12] border border-white/15 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl my-8 flex flex-col max-h-[92vh]"
          >
            {/* Header */}
            <div className="p-6 md:p-8 border-b border-white/10 flex items-center justify-between bg-zinc-950/60">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <UserPlus size={18} />
                </div>
                <div>
                  <h2
                    id="manual-booking-modal-title"
                    className="text-xl md:text-2xl font-serif text-white flex items-center gap-2"
                  >
                    {isArtist ? "Book Client / Reference" : "Manual Booking Entry"}
                  </h2>
                  <p className="text-white/40 text-xs font-sans font-light">
                    {isArtist
                      ? "Direct client booking attributed to your portfolio for commission and loyalty tracking."
                      : "Direct front-desk walk-in or studio reservation."}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="text-white/40 hover:text-white p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Form Body */}
            <form
              onSubmit={handleSubmit}
              className="p-6 md:p-8 overflow-y-auto space-y-6 text-sm font-sans flex-1"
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

              {/* Client Credentials */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-white/60 text-xs font-medium flex items-center justify-between">
                    <span>Client Full Name *</span>
                    <span className="text-emerald-400 text-[9px] uppercase tracking-wider font-mono">
                      Required
                    </span>
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    placeholder="e.g. Liam Walker"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full min-h-[44px] bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-white placeholder:text-white/20 text-sm focus:outline-none transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-white/60 text-xs font-medium flex items-center justify-between">
                    <span>Phone / WhatsApp</span>
                    <span className="text-white/30 text-[9px] uppercase tracking-wider font-mono">
                      Recommended
                    </span>
                  </label>
                  <input
                    type="tel"
                    placeholder="+977 9800000000"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    className="w-full min-h-[44px] bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-white placeholder:text-white/20 text-sm focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-white/60 text-xs font-medium flex items-center justify-between">
                  <span>Client Email Address</span>
                  <span className="text-white/30 text-[9px] uppercase tracking-wider font-mono">
                    Optional
                  </span>
                </label>
                <input
                  type="email"
                  placeholder={
                    isArtist
                      ? "client@example.com (Recommended for confirmation)"
                      : "client@example.com (Optional for walk-ins)"
                  }
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  className="w-full min-h-[44px] bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-white placeholder:text-white/20 text-sm focus:outline-none transition-colors"
                />
              </div>

              {/* Session Date, Artist & Timing */}
              <div className="p-4 rounded-2xl bg-zinc-900/40 border border-white/10 space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <span className="text-white/70 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
                    <Calendar size={13} className="text-emerald-400" />
                    Session Timing &amp; Schedule
                  </span>

                  {!isArtist ? (
                    <div className="flex items-center gap-1.5 bg-black/60 p-1 rounded-xl border border-white/10 text-xs">
                      <button
                        type="button"
                        onClick={() => setSlotType("immediate")}
                        className={`min-h-[34px] px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                          slotType === "immediate"
                            ? "bg-emerald-500 text-black font-bold shadow-sm"
                            : "text-white/50 hover:text-white"
                        }`}
                      >
                        <Sparkles size={11} />
                        <span>Right Now (Walk-in)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSlotType("scheduled")}
                        className={`min-h-[34px] px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                          slotType === "scheduled"
                            ? "bg-white text-black font-bold shadow-sm"
                            : "text-white/50 hover:text-white"
                        }`}
                      >
                        <Clock size={11} />
                        <span>Scheduled</span>
                      </button>
                    </div>
                  ) : (
                    <span className="text-[10px] font-mono uppercase tracking-wider px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      Scheduled Appointment
                    </span>
                  )}
                </div>

                {/* Date + Assigned Artist Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="manual-booking-date"
                      className="text-white/50 text-[11px] uppercase tracking-wider font-medium block"
                    >
                      Session Date
                    </label>
                    <input
                      id="manual-booking-date"
                      type="date"
                      required
                      value={requestedDate}
                      onChange={(e) => setRequestedDate(e.target.value)}
                      className="w-full min-h-[44px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none [color-scheme:dark]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="manual-booking-artist"
                      className="text-white/50 text-[11px] uppercase tracking-wider font-medium block"
                    >
                      Assigned Resident Master
                    </label>
                    <select
                      id="manual-booking-artist"
                      value={preferredArtist}
                      onChange={(e) => setPreferredArtist(e.target.value)}
                      className="w-full min-h-[44px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none cursor-pointer"
                    >
                      <option value="Any Available Artist" className="bg-zinc-950">
                        Any Available Resident Master
                      </option>
                      {uniqueArtistNames.map((name) => (
                        <option key={name} value={name} className="bg-zinc-950">
                          {name} (Resident Master)
                        </option>
                      ))}
                      <option value="Guest Artist" className="bg-zinc-950">
                        Visiting Guest Artist
                      </option>
                    </select>
                  </div>
                </div>

                {/* Immediate Walk-in Indicator OR Start Time + Duration Picker */}
                {slotType === "immediate" ? (
                  <div className="w-full min-h-[44px] bg-emerald-950/40 border border-emerald-500/30 rounded-xl px-4 py-2.5 text-emerald-300 text-xs font-mono flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                    <span>Immediate Live Session (Walk-in right now)</span>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-white/10">
                    <SessionTimePicker
                      idPrefix="manual-booking"
                      mode={timeMode}
                      onModeChange={setTimeMode}
                      startMinutes={startMinutes}
                      onStartMinutesChange={setStartMinutes}
                      durationMinutes={durationMinutes}
                      onDurationMinutesChange={setDurationMinutes}
                      customText={customSlot}
                      onCustomTextChange={setCustomSlot}
                      date={requestedDate}
                      preferredArtist={preferredArtist}
                      existingBookings={existingBookings}
                      openTime={openTime}
                      closeTime={closeTime}
                      maxBookingsPerSlot={maxBookingsPerSlot}
                      label="Session Time *"
                    />
                  </div>
                )}
              </div>

              {/* Placement & Quick Pills */}
              <div className="space-y-2">
                <label className="text-white/60 text-xs font-medium block">
                  Anatomical Placement
                </label>
                <input
                  type="text"
                  placeholder="e.g. Left Inner Forearm, Ribs"
                  value={placement}
                  onChange={(e) => setPlacement(e.target.value)}
                  className="w-full min-h-[42px] bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2 text-white placeholder:text-white/20 text-xs focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {PLACEMENT_PILLS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPlacement(p)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-mono tracking-wider transition-colors cursor-pointer border ${
                        placement === p
                          ? "bg-white/20 text-white border-white/40"
                          : "bg-white/5 text-white/40 border-white/5 hover:text-white/80"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Size & Quick Pills */}
              <div className="space-y-2">
                <label className="text-white/60 text-xs font-medium block">
                  Estimated Dimensions / Scope
                </label>
                <input
                  type="text"
                  placeholder="e.g. Palm Size (~10x12cm), 2-3 hours"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  className="w-full min-h-[42px] bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2 text-white placeholder:text-white/20 text-xs focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {SIZE_PILLS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSize(s)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-mono tracking-wider transition-colors cursor-pointer border ${
                        size === s
                          ? "bg-white/20 text-white border-white/40"
                          : "bg-white/5 text-white/40 border-white/5 hover:text-white/80"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Concept / Idea */}
              <div className="space-y-1.5">
                <label className="text-white/60 text-xs font-medium block">
                  Tattoo Concept / Design Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="Brief description of the tattoo design or motif..."
                  value={concept}
                  onChange={(e) => setConcept(e.target.value)}
                  className="w-full bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl p-3.5 text-white placeholder:text-white/20 text-xs focus:outline-none resize-none"
                />
              </div>

              {/* Status & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
                <div className="space-y-1.5">
                  <label className="text-white/60 text-xs font-medium block">
                    Initial Booking Status
                  </label>
                  {isArtist ? (
                    <div className="py-2.5 px-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300 text-xs font-mono flex items-center gap-2">
                      <ShieldAlert size={13} className="shrink-0" />
                      <span>Pending Admin Approval</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setStatus("confirmed")}
                        className={`min-h-[42px] py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                          status === "confirmed"
                            ? "bg-emerald-500 text-black border-emerald-400 shadow-md"
                            : "border-white/10 text-white/50 hover:bg-white/5"
                        }`}
                      >
                        <Check size={13} />
                        <span>Confirmed</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatus("completed")}
                        className={`min-h-[42px] py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                          status === "completed"
                            ? "bg-white text-black border-white shadow-md"
                            : "border-white/10 text-white/50 hover:bg-white/5"
                        }`}
                      >
                        <span>Completed</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-white/60 text-xs font-medium block">
                    Internal Atelier Notes
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Paid in cash, referral from hostel"
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    className="w-full min-h-[42px] bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white placeholder:text-white/20 text-xs focus:outline-none"
                  />
                </div>
              </div>

              {/* Referral Attribution Block */}
              {isArtist ? (
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
                      <Check size={14} />
                    </div>
                    <div>
                      <div className="text-white font-medium">
                        Auto-Attributed to Your Artist Profile
                      </div>
                      <div className="text-emerald-400/80 text-[11px] font-mono">
                        {currentUser?.name} ({currentUser?.email}) • Commission &amp; Loyalty Tracked
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] uppercase font-mono tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                    Staff Attributed
                  </span>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-zinc-900/40 border border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-white/70 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
                      <Sparkles size={12} className="text-amber-400" />
                      Staff Referral Attribution (Optional)
                    </label>
                    <span className="text-white/30 text-[10px] font-mono">
                      Commission &amp; Leaderboard
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <span className="text-white/40 text-[10px] uppercase tracking-wider block">
                        Staff / Artist Name
                      </span>
                      <input
                        type="text"
                        placeholder="e.g. Erik, Valentina, or Front Desk"
                        value={referredByName}
                        onChange={(e) => setReferredByName(e.target.value)}
                        className="w-full min-h-[40px] bg-black/70 border border-white/15 focus:border-white/40 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-white/40 text-[10px] uppercase tracking-wider block">
                        Staff / Artist Email
                      </span>
                      <input
                        type="email"
                        placeholder="e.g. artist@studio.com"
                        value={referredByEmail}
                        onChange={(e) => setReferredByEmail(e.target.value)}
                        className="w-full min-h-[40px] bg-black/70 border border-white/15 focus:border-white/40 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Submit Action */}
              <div className="pt-4 border-t border-white/10 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={loading}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-white/10 text-white/60 hover:text-white hover:bg-white/5 text-xs font-sans uppercase tracking-wider cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] bg-white hover:bg-zinc-200 text-black font-sans text-xs font-bold uppercase tracking-wider px-6 py-2.5 rounded-xl transition-all shadow-lg flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                      <span>Reserving...</span>
                    </>
                  ) : (
                    <>
                      <Check size={14} />
                      <span>{isArtist ? "Submit Booking Request" : "Confirm & Block Slot"}</span>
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
