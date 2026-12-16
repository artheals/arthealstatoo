"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  CheckCircle2,
  Calendar,
  AlertCircle,
  User,
  RefreshCw,
  Banknote,
} from "lucide-react";
import type { Booking } from "@/lib/supabase/queries";
import type { DepositStatus, PaymentMethod } from "@/types/supabase";
import { PAYMENT_METHOD_OPTIONS, sanitizeNprAmount } from "@/lib/finance";
import {
  getStudioDateString,
  formatTimeSlotDisplay,
  buildSlotRangeLabel,
  suggestStartAndDuration,
} from "@/lib/slots";
import SessionTimePicker from "@/components/ui/SessionTimePicker";

export interface ConfirmBookingSchedulePayload {
  id: string;
  requestedDate: string;
  requestedTimeSlot: string;
  preferredArtist: string;
  adminNotes: string;
  depositAmount?: number;
  depositStatus?: DepositStatus;
  paymentMethod?: PaymentMethod;
}

interface ConfirmBookingModalProps {
  isOpen: boolean;
  booking: Booking | null;
  onClose: () => void;
  onConfirm: (payload: ConfirmBookingSchedulePayload) => Promise<void>;
  slotOptions?: string[];
  openTime?: string;
  closeTime?: string;
  artists?: { id: string; name: string }[];
  existingBookings?: Booking[];
  maxBookingsPerSlot?: number;
}

export default function ConfirmBookingModal({
  isOpen,
  booking,
  onClose,
  onConfirm,
  openTime = "10:00",
  closeTime = "20:00",
  artists = [],
  existingBookings = [],
  maxBookingsPerSlot = 2,
}: ConfirmBookingModalProps) {
  const [requestedDate, setRequestedDate] = useState("");
  const [timeMode, setTimeMode] = useState<"picker" | "custom">("picker");
  const [startMinutes, setStartMinutes] = useState(11 * 60);
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [customSlot, setCustomSlot] = useState("");
  const [preferredArtist, setPreferredArtist] = useState("Any Available Artist");
  const [adminNotes, setAdminNotes] = useState("");
  const [depositInput, setDepositInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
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
      current !== "Any Resident Artist" &&
      current !== "Any Studio Artist" &&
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
    const initial = suggestStartAndDuration({
      existingSlot: booking.requestedTimeSlot,
      size: booking.size,
      openTime,
      closeTime,
      preserveNonRangeAsCustom: false,
    });
    setTimeMode(initial.mode);
    setStartMinutes(initial.startMinutes);
    setDurationMinutes(initial.durationMinutes);
    setCustomSlot(initial.customText);
    setPreferredArtist(
      !booking.preferredArtist ||
        booking.preferredArtist === "Any Resident" ||
        booking.preferredArtist === "Any Resident Artist" ||
        booking.preferredArtist === "Any Studio Artist"
        ? "Any Available Artist"
        : booking.preferredArtist
    );
    setAdminNotes(booking.adminNotes || "");
    setDepositInput(
      booking.depositAmount && booking.depositAmount > 0
        ? String(booking.depositAmount)
        : ""
    );
    setPaymentMethod(booking.paymentMethod || "cash");
    setError(null);
    setSubmitting(false);
  }, [booking, isOpen, openTime, closeTime]);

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

  const activeTimeSlot =
    timeMode === "custom"
      ? customSlot.trim()
      : buildSlotRangeLabel(startMinutes, durationMinutes);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;

    if (!requestedDate || !/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
      setError("Please select a valid session date.");
      return;
    }
    if (!activeTimeSlot) {
      setError("Please select a start time and duration, or enter a custom session time.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const depositNum = sanitizeNprAmount(depositInput);
      const initialDeposit = booking.depositAmount || 0;
      const shouldIncludePayment = depositNum > 0 || initialDeposit > 0;

      await onConfirm({
        id: booking._id,
        requestedDate,
        requestedTimeSlot: activeTimeSlot,
        preferredArtist,
        adminNotes: adminNotes.trim(),
        ...(shouldIncludePayment
          ? {
              depositAmount: depositNum,
              depositStatus: depositNum > 0 ? "paid" : "unpaid",
              paymentMethod,
            }
          : {}),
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
                    Pick the start time and session length for {booking.clientName}, then confirm &amp; notify.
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
                  {booking.placement && (
                    <span>
                      Placement: <strong className="text-white/90">{booking.placement}</strong>
                    </span>
                  )}
                  {booking.size && (
                    <span>
                      Size: <strong className="text-white/90">{booking.size}</strong>
                    </span>
                  )}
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
                    <span>Session Date *</span>
                  </label>
                  <input
                    id="confirm-session-date"
                    type="date"
                    required
                    value={requestedDate}
                    onChange={(e) => setRequestedDate(e.target.value)}
                    className="w-full min-h-[44px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none [color-scheme:dark]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="confirm-assigned-artist"
                    className="text-white/60 text-xs font-medium flex items-center gap-1.5"
                  >
                    <User size={13} className="text-emerald-400" />
                    <span>Assigned Resident Artist</span>
                  </label>
                  <select
                    id="confirm-assigned-artist"
                    value={preferredArtist}
                    onChange={(e) => setPreferredArtist(e.target.value)}
                    className="w-full min-h-[44px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none cursor-pointer"
                  >
                    <option value="Any Available Artist" className="bg-zinc-950">
                      Any Available Resident Artist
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

              {/* Start Time + Duration Picker with Live Artist Schedule & Overlap Check */}
              <div className="p-4 rounded-2xl bg-zinc-900/50 border border-white/10">
                <SessionTimePicker
                  idPrefix="confirm-booking"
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
                  label="Assign Session Time *"
                />
              </div>

              {/* Optional Deposit Collected */}
              <div className="p-4 rounded-2xl bg-zinc-900/45 border border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-white/75 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
                    <Banknote size={13} className="text-emerald-400" />
                    <span>Deposit Collected (Optional — NPR)</span>
                  </span>
                  <span className="text-white/35 text-[10px] font-mono">
                    Leave blank if unpaid
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="confirm-deposit-npr"
                      className="text-white/45 text-[10px] uppercase tracking-wider block"
                    >
                      Deposit Amount (Rs.)
                    </label>
                    <input
                      id="confirm-deposit-npr"
                      type="number"
                      min={0}
                      step={100}
                      inputMode="numeric"
                      placeholder="e.g. 2000"
                      value={depositInput}
                      onChange={(e) => setDepositInput(e.target.value)}
                      className="w-full min-h-[42px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white font-mono text-xs placeholder:text-white/25 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="confirm-payment-method"
                      className="text-white/45 text-[10px] uppercase tracking-wider block"
                    >
                      Payment Method
                    </label>
                    <select
                      id="confirm-payment-method"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full min-h-[42px] bg-black/70 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none cursor-pointer"
                    >
                      {PAYMENT_METHOD_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id} className="bg-zinc-950">
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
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
                  className="w-full min-h-[44px] bg-zinc-900/80 border border-white/15 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-white placeholder:text-white/25 text-xs focus:outline-none"
                />
              </div>

              {/* Footer Actions */}
              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-white/10 text-white/60 hover:text-white hover:bg-white/5 text-xs font-sans uppercase tracking-wider cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] bg-emerald-500 hover:bg-emerald-400 text-black font-sans text-xs font-bold uppercase tracking-wider px-6 py-2.5 rounded-xl transition-colors shadow-lg shadow-emerald-500/20 flex items-center gap-2 cursor-pointer disabled:opacity-50"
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
