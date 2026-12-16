"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Edit3,
  Calendar,
  Check,
  AlertCircle,
  User,
  ShieldAlert,
  Mail,
  Banknote,
} from "lucide-react";
import type { Booking, DepositStatus, PaymentMethod } from "@/types/supabase";
import {
  DEPOSIT_STATUS_OPTIONS,
  PAYMENT_METHOD_OPTIONS,
  sanitizeNprAmount,
} from "@/lib/finance";
import {
  getStudioDateString,
  buildSlotRangeLabel,
  suggestStartAndDuration,
} from "@/lib/slots";
import SessionTimePicker from "@/components/ui/SessionTimePicker";

interface EditBookingModalProps {
  isOpen: boolean;
  booking: Booking | null;
  onClose: () => void;
  onSuccess: (updatedBooking: Booking, rescheduleEmailSent?: boolean) => void;
  isArtist?: boolean;
  slotOptions?: string[];
  openTime?: string;
  closeTime?: string;
  artists?: { id: string; name: string }[];
  existingBookings?: Booking[];
  maxBookingsPerSlot?: number;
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

export default function EditBookingModal({
  isOpen,
  booking,
  onClose,
  onSuccess,
  isArtist = false,
  openTime = "10:00",
  closeTime = "20:00",
  artists = [],
  existingBookings = [],
  maxBookingsPerSlot = 2,
}: EditBookingModalProps) {
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [requestedDate, setRequestedDate] = useState("");
  const [timeMode, setTimeMode] = useState<"picker" | "custom">("picker");
  const [startMinutes, setStartMinutes] = useState(11 * 60);
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [customSlot, setCustomSlot] = useState("");
  const [preferredArtist, setPreferredArtist] = useState("Any Available Artist");
  const [placement, setPlacement] = useState("");
  const [size, setSize] = useState("");
  const [concept, setConcept] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [notifyOnReschedule, setNotifyOnReschedule] = useState(true);
  const [depositInput, setDepositInput] = useState("");
  const [depositStatus, setDepositStatus] = useState<DepositStatus>("unpaid");
  const [finalPaymentInput, setFinalPaymentInput] = useState("");
  const [tipInput, setTipInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");

  const [loading, setLoading] = useState(false);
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
      current !== "Any Resident Artist" &&
      current !== "Any Studio Artist" &&
      current !== "Guest Artist" &&
      !names.some((n) => n.toLowerCase() === current.toLowerCase())
    ) {
      names.unshift(current);
    }
    return names;
  }, [artists, booking?.preferredArtist]);

  const initialPreferredArtist =
    !booking?.preferredArtist ||
    booking.preferredArtist === "Any Resident" ||
    booking.preferredArtist === "Any Resident Artist" ||
    booking.preferredArtist === "Any Studio Artist"
      ? "Any Available Artist"
      : booking.preferredArtist;

  useEffect(() => {
    if (booking && isOpen) {
      setClientName(booking.clientName || "");
      setClientPhone(booking.clientPhone || "");
      setClientEmail(booking.clientEmail || "");
      setRequestedDate(booking.requestedDate || getStudioDateString(0));

      const initial = suggestStartAndDuration({
        existingSlot: booking.requestedTimeSlot,
        size: booking.size,
        openTime,
        closeTime,
        preserveNonRangeAsCustom: true,
      });
      setTimeMode(initial.mode);
      setStartMinutes(initial.startMinutes);
      setDurationMinutes(initial.durationMinutes);
      setCustomSlot(initial.customText);

      setPreferredArtist(initialPreferredArtist);
      setPlacement(booking.placement || "");
      setSize(booking.size || "");
      setConcept(booking.concept || "");
      setAdminNotes(booking.adminNotes || "");
      setNotifyOnReschedule(true);
      const initDeposit = booking.depositAmount || 0;
      setDepositInput(initDeposit > 0 ? String(initDeposit) : "");
      setDepositStatus(
        booking.depositStatus || (initDeposit > 0 ? "paid" : "unpaid")
      );
      setFinalPaymentInput(
        booking.finalPayment && booking.finalPayment > 0
          ? String(booking.finalPayment)
          : ""
      );
      setTipInput(
        booking.tipAmount && booking.tipAmount > 0 ? String(booking.tipAmount) : ""
      );
      setPaymentMethod(booking.paymentMethod || "cash");
      setError(null);
    }
  }, [booking, isOpen, openTime, closeTime, initialPreferredArtist]);

  const activeTimeSlot =
    timeMode === "custom"
      ? customSlot.trim()
      : buildSlotRangeLabel(startMinutes, durationMinutes);

  const scheduleChanged = Boolean(
    booking &&
      (requestedDate !== (booking.requestedDate || "") ||
        activeTimeSlot !== (booking.requestedTimeSlot || "") ||
        (!isArtist && preferredArtist !== initialPreferredArtist))
  );
  const canSendRescheduleEmail = Boolean(
    !isArtist &&
      booking?.status === "confirmed" &&
      clientEmail.trim() &&
      scheduleChanged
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;

    if (!clientName.trim()) {
      setError("Please provide the client's name.");
      return;
    }

    if (!requestedDate || !/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
      setError("Please select a valid session date.");
      return;
    }

    if (!activeTimeSlot) {
      setError("Please provide a session time.");
      return;
    }

    setError(null);
    setLoading(true);

    const depositNum = sanitizeNprAmount(depositInput);
    const finalNum = sanitizeNprAmount(finalPaymentInput);
    const tipNum = sanitizeNprAmount(tipInput);
    const initDeposit = booking.depositAmount || 0;
    const initDepositStatus: DepositStatus =
      booking.depositStatus || (initDeposit > 0 ? "paid" : "unpaid");
    const initFinal = booking.finalPayment || 0;
    const initTip = booking.tipAmount || 0;
    const initMethod: PaymentMethod = booking.paymentMethod || "cash";

    const paymentChanged =
      !isArtist &&
      (depositNum !== initDeposit ||
        depositStatus !== initDepositStatus ||
        finalNum !== initFinal ||
        tipNum !== initTip ||
        paymentMethod !== initMethod);

    try {
      const res = await fetch("/api/admin/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_details",
          id: booking._id,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim() || null,
          clientEmail: clientEmail.trim() || null,
          requestedDate,
          requestedTimeSlot: activeTimeSlot,
          ...(!isArtist ? { preferredArtist } : {}),
          placement: placement.trim() || null,
          size: size.trim() || null,
          concept: concept.trim() || null,
          adminNotes: adminNotes.trim(),
          notifyClient: canSendRescheduleEmail && notifyOnReschedule,
          ...(paymentChanged
            ? {
                depositAmount: depositNum,
                depositStatus,
                finalPayment: finalNum,
                tipAmount: tipNum,
                paymentMethod,
              }
            : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Failed to update booking details");
      }

      onSuccess(data.booking, Boolean(data.notification?.deliveredLive));
      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "An unexpected error occurred while saving.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const status = booking?.status || "pending";

  return (
    <AnimatePresence>
      {isOpen && booking && (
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
            aria-labelledby="edit-booking-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0c0d12] border border-white/15 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl my-8 flex flex-col max-h-[92vh]"
          >
            {/* Header */}
            <div className="p-6 md:p-8 border-b border-white/10 flex items-center justify-between bg-zinc-950/60">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Edit3 size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2
                      id="edit-booking-modal-title"
                      className="text-xl md:text-2xl font-serif text-white"
                    >
                      Edit Booking Details
                    </h2>
                    {booking.bookingRef && (
                      <span className="font-mono text-xs uppercase bg-white/10 text-white/70 px-2 py-0.5 rounded-md border border-white/10">
                        {booking.bookingRef}
                      </span>
                    )}
                  </div>
                  <p className="text-white/40 text-xs font-sans font-light mt-0.5">
                    {isArtist
                      ? "Update appointment details and tattoo specifications for this client."
                      : "Update client contact information, session date & time, and tattoo details."}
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

              {/* Status Information Banner */}
              <div className="p-4 rounded-2xl bg-zinc-900/60 border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="text-white/50 uppercase tracking-widest text-[10px] font-mono font-semibold">
                    Current Status:
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      status === "confirmed"
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                        : status === "completed"
                        ? "bg-white/10 text-white border border-white/20"
                        : status === "cancelled"
                        ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                        : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                    }`}
                  >
                    {status === "confirmed"
                      ? "Confirmed Session"
                      : status === "completed"
                      ? "Completed Session"
                      : status === "cancelled"
                      ? "Cancelled"
                      : "Awaiting Admin Approval"}
                  </span>
                </div>

                {isArtist && (
                  <div className="flex items-center gap-1.5 text-white/40 text-[11px] font-mono">
                    <ShieldAlert size={12} className="text-amber-400/80" />
                    <span>Approvals and declines are managed by studio admin</span>
                  </div>
                )}
              </div>

              {/* Client Credentials */}
              <div className="space-y-4">
                <span className="text-white/70 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
                  <User size={13} className="text-emerald-400" />
                  Client Information
                </span>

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
                        Optional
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
                    placeholder="client@example.com"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    className="w-full min-h-[44px] bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-white placeholder:text-white/20 text-sm focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {/* Session Date, Artist & Start Time + Duration */}
              <div className="p-4 rounded-2xl bg-zinc-900/40 border border-white/10 space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-white/70 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
                    <Calendar size={13} className="text-emerald-400" />
                    Scheduled Session Timing
                  </span>
                  <span className="text-[10px] font-mono uppercase tracking-wider px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    Appointment Schedule
                  </span>
                </div>

                <div className={`grid grid-cols-1 ${!isArtist ? "sm:grid-cols-2" : ""} gap-3`}>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-booking-date"
                      className="text-white/50 text-[11px] uppercase tracking-wider font-medium block"
                    >
                      Session Date *
                    </label>
                    <input
                      id="edit-booking-date"
                      type="date"
                      required
                      value={requestedDate}
                      onChange={(e) => setRequestedDate(e.target.value)}
                      className="w-full min-h-[44px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none [color-scheme:dark]"
                    />
                  </div>

                  {!isArtist && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-booking-artist"
                        className="text-white/50 text-[11px] uppercase tracking-wider font-medium block"
                      >
                        Assigned Resident Artist
                      </label>
                      <select
                        id="edit-booking-artist"
                        value={preferredArtist}
                        onChange={(e) => setPreferredArtist(e.target.value)}
                        className="w-full min-h-[44px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none cursor-pointer"
                      >
                        <option value="Any Available Artist" className="bg-zinc-950">
                          Any Available Resident Artist
                        </option>
                        {uniqueArtistNames.map((name) => (
                          <option key={name} value={name} className="bg-zinc-950">
                            {name} (Resident Artist)
                          </option>
                        ))}
                        <option value="Guest Artist" className="bg-zinc-950">
                          Visiting Guest Artist
                        </option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-white/10">
                  <SessionTimePicker
                    idPrefix="edit-booking"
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
                    excludeBookingId={booking._id}
                    openTime={openTime}
                    closeTime={closeTime}
                    maxBookingsPerSlot={maxBookingsPerSlot}
                    label="Session Time *"
                  />
                </div>

                {/* Auto-Notify Client on Reschedule (Only appears when a Confirmed booking's schedule changed) */}
                {canSendRescheduleEmail && (
                  <label className="flex items-start gap-3 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifyOnReschedule}
                      onChange={(e) => setNotifyOnReschedule(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-emerald-500 rounded cursor-pointer shrink-0"
                    />
                    <div className="space-y-0.5 text-xs">
                      <div className="text-emerald-200 font-semibold flex items-center gap-1.5">
                        <Mail size={13} className="text-emerald-400" />
                        <span>Email updated schedule to client</span>
                      </div>
                      <p className="text-emerald-200/70 text-[11px]">
                        Automatically sends a &ldquo;Session Rescheduled&rdquo; email with an updated Google Calendar link to{" "}
                        <span className="font-mono text-white/90">{clientEmail.trim()}</span>.
                      </p>
                    </div>
                  </label>
                )}
              </div>

              {/* Tattoo Placement & Size */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-white/60 text-xs font-medium block">
                    Body Placement
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Left Inner Forearm"
                    value={placement}
                    onChange={(e) => setPlacement(e.target.value)}
                    className="w-full min-h-[42px] bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white placeholder:text-white/20 text-xs focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {PLACEMENT_PILLS.slice(0, 4).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPlacement(p)}
                        className={`px-2 py-0.5 rounded-md text-[10px] transition-colors cursor-pointer border ${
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

                <div className="space-y-1.5">
                  <label className="text-white/60 text-xs font-medium block">
                    Estimated Sizing
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Medium (10-15cm)"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    className="w-full min-h-[42px] bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white placeholder:text-white/20 text-xs focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {SIZE_PILLS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSize(s)}
                        className={`px-2 py-0.5 rounded-md text-[10px] transition-colors cursor-pointer border ${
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
              </div>

              {/* Concept / Idea */}
              <div className="space-y-1.5">
                <label className="text-white/60 text-xs font-medium block">
                  Tattoo Concept &amp; Motif Notes
                </label>
                <textarea
                  rows={3}
                  placeholder="Description of the tattoo design, theme, or motif..."
                  value={concept}
                  onChange={(e) => setConcept(e.target.value)}
                  className="w-full bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl p-3.5 text-white placeholder:text-white/20 text-xs focus:outline-none resize-none"
                />
              </div>

              {/* Payment & Settlement Ledger (Admin / Manager only) */}
              {!isArtist && (
                <div className="p-4 rounded-2xl bg-zinc-900/45 border border-white/10 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-white/75 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
                      <Banknote size={13} className="text-emerald-400" />
                      <span>Payment &amp; Settlement (Optional — NPR)</span>
                    </span>
                    <span className="text-white/35 text-[10px] font-mono">
                      Forfeited deposits count in settlement
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="edit-deposit-npr"
                        className="text-white/45 text-[10px] uppercase tracking-wider block"
                      >
                        Deposit (Rs.)
                      </label>
                      <input
                        id="edit-deposit-npr"
                        type="number"
                        min={0}
                        step={100}
                        inputMode="numeric"
                        placeholder="0"
                        value={depositInput}
                        onChange={(e) => {
                          const next = e.target.value;
                          setDepositInput(next);
                          if (sanitizeNprAmount(next) > 0 && depositStatus === "unpaid") {
                            setDepositStatus("paid");
                          }
                        }}
                        className="w-full min-h-[40px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-3 py-2 text-white font-mono text-xs placeholder:text-white/25 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="edit-deposit-status"
                        className="text-white/45 text-[10px] uppercase tracking-wider block"
                      >
                        Deposit Status
                      </label>
                      <select
                        id="edit-deposit-status"
                        value={depositStatus}
                        onChange={(e) => setDepositStatus(e.target.value as DepositStatus)}
                        className="w-full min-h-[40px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-3 py-2 text-white text-xs focus:outline-none cursor-pointer"
                      >
                        {DEPOSIT_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id} className="bg-zinc-950">
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="edit-payment-method"
                        className="text-white/45 text-[10px] uppercase tracking-wider block"
                      >
                        Payment Method
                      </label>
                      <select
                        id="edit-payment-method"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                        className="w-full min-h-[40px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-3 py-2 text-white text-xs focus:outline-none cursor-pointer"
                      >
                        {PAYMENT_METHOD_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id} className="bg-zinc-950">
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                    <div className="space-y-1">
                      <label
                        htmlFor="edit-final-payment-npr"
                        className="text-white/45 text-[10px] uppercase tracking-wider block"
                      >
                        Final Payment — Total Tattoo Price (Rs.)
                      </label>
                      <input
                        id="edit-final-payment-npr"
                        type="number"
                        min={0}
                        step={500}
                        inputMode="numeric"
                        placeholder="0"
                        value={finalPaymentInput}
                        onChange={(e) => setFinalPaymentInput(e.target.value)}
                        className="w-full min-h-[40px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-3 py-2 text-white font-mono text-xs placeholder:text-white/25 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="edit-tip-npr"
                        className="text-white/45 text-[10px] uppercase tracking-wider block"
                      >
                        Tips (Rs.)
                      </label>
                      <input
                        id="edit-tip-npr"
                        type="number"
                        min={0}
                        step={100}
                        inputMode="numeric"
                        placeholder="0"
                        value={tipInput}
                        onChange={(e) => setTipInput(e.target.value)}
                        className="w-full min-h-[40px] bg-black/70 border border-white/15 focus:border-[#C5A059] rounded-xl px-3 py-2 text-white font-mono text-xs placeholder:text-white/25 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Internal Notes */}
              <div className="space-y-1.5">
                <label className="text-white/60 text-xs font-medium block">
                  Studio Notes &amp; Instructions
                </label>
                <input
                  type="text"
                  placeholder="e.g. Reference photos discussed on Instagram, deposit status..."
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  className="w-full min-h-[42px] bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white placeholder:text-white/20 text-xs focus:outline-none"
                />
              </div>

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
                  className="min-h-[44px] bg-emerald-500 hover:bg-emerald-400 text-black font-sans text-xs font-bold uppercase tracking-wider px-6 py-2.5 rounded-xl transition-all shadow-lg flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <Check size={14} />
                      <span>Save Changes</span>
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
