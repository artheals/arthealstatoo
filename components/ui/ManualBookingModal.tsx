"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  UserPlus,
  Phone,
  MessageSquare,
  Footprints,
  Clock,
  Calendar,
  Check,
  AlertCircle,
  AlertTriangle,
  Sparkles,
  ShieldAlert,
} from "lucide-react";
import type { Booking } from "@/lib/supabase/queries";
import {
  DEFAULT_STUDIO_SLOTS,
  getStudioDateString,
  detectSlotConflicts,
} from "@/lib/slots";

interface ManualBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (booking: Booking) => void;
  artists?: { id: string; name: string }[];
  slotOptions?: string[];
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
  slotOptions,
  initialDate,
  initialSlot,
  existingBookings = [],
  maxBookingsPerSlot = 2,
  currentUser = null,
}: ManualBookingModalProps) {
  const slots =
    slotOptions && slotOptions.length > 0 ? slotOptions : DEFAULT_STUDIO_SLOTS;
  const isArtist = currentUser?.role === "artist";

  // Form State
  const [source, setSource] = useState<"walk-in" | "phone" | "dm">(
    isArtist ? "dm" : "walk-in"
  );
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [requestedDate, setRequestedDate] = useState(() => getStudioDateString(0));

  // Time Slot Selection (Immediate vs Scheduled)
  const [slotType, setSlotType] = useState<"immediate" | "scheduled">(
    isArtist ? "scheduled" : "immediate"
  );
  const [selectedSlot, setSelectedSlot] = useState(slots[0] || "10:00 AM – 12:00 PM");
  const [customSlot, setCustomSlot] = useState("");
  const [isCustomSlot, setIsCustomSlot] = useState(false);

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
    setSource(artistMode ? "dm" : hasPrefillSlot ? "phone" : "walk-in");
    setClientName("");
    setClientPhone("");
    setClientEmail("");
    setRequestedDate(initialDate || getStudioDateString(0));
    setSlotType(artistMode || hasPrefillSlot ? "scheduled" : "immediate");

    if (hasPrefillSlot && initialSlot) {
      if (slots.includes(initialSlot)) {
        setSelectedSlot(initialSlot);
        setIsCustomSlot(false);
        setCustomSlot("");
      } else {
        setSelectedSlot(slots[0] || "10:00 AM – 12:00 PM");
        setCustomSlot(initialSlot);
        setIsCustomSlot(true);
      }
    } else {
      setSelectedSlot(slots[0] || "10:00 AM – 12:00 PM");
      setCustomSlot("");
      setIsCustomSlot(false);
    }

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isOpen,
    initialDate,
    initialSlot,
    currentUser?.id,
    currentUser?.role,
    currentUser?.name,
    currentUser?.email,
  ]);

  const activeScheduledSlot =
    slotType === "scheduled"
      ? isCustomSlot && customSlot.trim()
        ? customSlot.trim()
        : selectedSlot
      : "";

  const conflict = useMemo(
    () =>
      slotType === "scheduled"
        ? detectSlotConflicts({
            bookings: existingBookings,
            date: requestedDate,
            slotLabel: activeScheduledSlot,
            preferredArtist,
            maxCapacity: maxBookingsPerSlot,
          })
        : null,
    [
      slotType,
      existingBookings,
      requestedDate,
      activeScheduledSlot,
      preferredArtist,
      maxBookingsPerSlot,
    ]
  );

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

    setError(null);
    setLoading(true);

    const timeSlot =
      slotType === "immediate"
        ? "Immediate Walk-in (Live Session)"
        : isCustomSlot && customSlot.trim()
        ? customSlot.trim()
        : selectedSlot;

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
                      : "Direct front-desk reservation for walk-in clients, phone calls, or WhatsApp."}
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

              {/* Source Selector (Admin / Manager only) */}
              {!isArtist && (
                <div className="space-y-2">
                  <label className="text-white/50 text-[10px] uppercase tracking-widest font-semibold block">
                    Booking Channel / Source
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      {
                        id: "walk-in" as const,
                        label: "Walk-in (Shop)",
                        icon: Footprints,
                        color: "text-blue-400 border-blue-500/40 bg-blue-500/10",
                      },
                      {
                        id: "phone" as const,
                        label: "Phone Call",
                        icon: Phone,
                        color: "text-purple-400 border-purple-500/40 bg-purple-500/10",
                      },
                      {
                        id: "dm" as const,
                        label: "WhatsApp / DM",
                        icon: MessageSquare,
                        color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
                      },
                    ].map((s) => {
                      const Icon = s.icon;
                      const active = source === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSource(s.id)}
                          className={`p-3 rounded-2xl border flex items-center justify-center gap-2 text-xs font-medium transition-all cursor-pointer ${
                            active
                              ? `${s.color} font-bold shadow-sm`
                              : "border-white/10 text-white/50 hover:bg-white/5 hover:text-white"
                          }`}
                        >
                          <Icon size={14} />
                          <span>{s.label}</span>
                        </button>
                      );
                    })}
                  </div>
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
                    className="w-full bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-white placeholder:text-white/20 text-sm focus:outline-none transition-colors"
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
                    className="w-full bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-white placeholder:text-white/20 text-sm focus:outline-none transition-colors"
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
                  className="w-full bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-white placeholder:text-white/20 text-sm focus:outline-none transition-colors"
                />
              </div>

              {/* Session Date & Time Slot */}
              <div className="p-4 rounded-2xl bg-zinc-900/40 border border-white/10 space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <span className="text-white/70 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
                    <Calendar size={13} className="text-emerald-400" />
                    Session Timing & Schedule
                  </span>

                  {!isArtist ? (
                    <div className="flex items-center gap-1.5 bg-black/60 p-1 rounded-xl border border-white/10 text-xs">
                      <button
                        type="button"
                        onClick={() => setSlotType("immediate")}
                        className={`px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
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
                        className={`px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <span className="text-white/40 text-[10px] uppercase tracking-wider block">
                      Session Date
                    </span>
                    <input
                      type="date"
                      required
                      value={requestedDate}
                      onChange={(e) => setRequestedDate(e.target.value)}
                      className="w-full bg-black/70 border border-white/15 focus:border-white/40 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <span className="text-white/40 text-[10px] uppercase tracking-wider block">
                      Time Slot
                    </span>
                    {slotType === "immediate" ? (
                      <div className="w-full bg-emerald-950/40 border border-emerald-500/30 rounded-xl px-3.5 py-2 text-emerald-300 text-xs font-mono flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        <span>Immediate Live Session (Now)</span>
                      </div>
                    ) : isCustomSlot ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="e.g. 2:30 PM – 4:30 PM"
                          value={customSlot}
                          onChange={(e) => setCustomSlot(e.target.value)}
                          className="w-full bg-black/70 border border-white/15 focus:border-white/40 rounded-xl px-3 py-2 text-white text-xs focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomSlot(false);
                            if (!slots.includes(selectedSlot)) {
                              setSelectedSlot(slots[0] || "10:00 AM – 12:00 PM");
                            }
                          }}
                          className="text-[10px] uppercase text-white/50 hover:text-white border border-white/10 px-2 rounded-lg cursor-pointer"
                        >
                          Presets
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <select
                          value={selectedSlot}
                          onChange={(e) => setSelectedSlot(e.target.value)}
                          className="w-full bg-black/70 border border-white/15 focus:border-white/40 rounded-xl px-3 py-2 text-white text-xs focus:outline-none cursor-pointer"
                        >
                          {slots.map((slot) => (
                            <option key={slot} value={slot} className="bg-zinc-950 text-white">
                              {slot}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomSlot(true);
                            setCustomSlot(selectedSlot);
                          }}
                          className="text-[10px] uppercase text-white/50 hover:text-white border border-white/10 px-2.5 rounded-lg whitespace-nowrap cursor-pointer"
                        >
                          Custom
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Slot / Artist Conflict Warning (Non-blocking for front-desk override) */}
                {conflict?.hasConflict && (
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
                          {conflict.totalInSlot}/{conflict.maxCapacity} chairs are already booked for{" "}
                          {requestedDate} ({activeScheduledSlot}).
                        </p>
                      )}
                      <p className="text-[11px] text-amber-200/70">
                        Front-desk override is allowed if you are intentionally adding an extra chair.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Resident Artist Choice */}
              <div className="space-y-1.5">
                <label className="text-white/60 text-xs font-medium block">
                  Assigned Resident Master
                </label>
                <select
                  value={preferredArtist}
                  onChange={(e) => setPreferredArtist(e.target.value)}
                  className="w-full bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none cursor-pointer"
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
                  className="w-full bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2 text-white placeholder:text-white/20 text-xs focus:outline-none"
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
                  className="w-full bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2 text-white placeholder:text-white/20 text-xs focus:outline-none"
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
                        className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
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
                        className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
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
                    className="w-full bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white placeholder:text-white/20 text-xs focus:outline-none"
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
                        {currentUser?.name} ({currentUser?.email}) • Commission & Loyalty Tracked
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
                      Commission & Leaderboard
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
                        className="w-full bg-black/70 border border-white/15 focus:border-white/40 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none"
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
                        className="w-full bg-black/70 border border-white/15 focus:border-white/40 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none"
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
                  className="px-5 py-2.5 rounded-xl border border-white/10 text-white/60 hover:text-white hover:bg-white/5 text-xs font-sans uppercase tracking-wider cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={loading}
                  className="bg-white hover:bg-zinc-200 text-black font-sans text-xs font-bold uppercase tracking-wider px-6 py-2.5 rounded-xl transition-all shadow-lg flex items-center gap-2 cursor-pointer disabled:opacity-50"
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
