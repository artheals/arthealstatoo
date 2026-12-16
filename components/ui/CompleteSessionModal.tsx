"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  CheckCircle2,
  Banknote,
  Sparkles,
  AlertCircle,
  Wallet,
} from "lucide-react";
import type { Booking, PaymentMethod } from "@/types/supabase";
import {
  PAYMENT_METHOD_OPTIONS,
  formatNpr,
  sanitizeNprAmount,
} from "@/lib/finance";
import { formatBsShort } from "@/lib/nepali-date";

export interface CompleteSessionPayload {
  id: string;
  depositAmount: number;
  depositStatus: "unpaid" | "paid" | "forfeited" | "refunded";
  finalPayment: number;
  tipAmount: number;
  paymentMethod: PaymentMethod;
  adminNotes: string;
}

interface CompleteSessionModalProps {
  isOpen: boolean;
  booking: Booking | null;
  onClose: () => void;
  onComplete: (payload: CompleteSessionPayload) => Promise<void>;
}

export default function CompleteSessionModal({
  isOpen,
  booking,
  onClose,
  onComplete,
}: CompleteSessionModalProps) {
  const [depositInput, setDepositInput] = useState("");
  const [finalPaymentInput, setFinalPaymentInput] = useState("");
  const [tipInput, setTipInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [adminNotes, setAdminNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !booking) return;
    setDepositInput(booking.depositAmount ? String(booking.depositAmount) : "");
    setFinalPaymentInput(booking.finalPayment ? String(booking.finalPayment) : "");
    setTipInput(booking.tipAmount ? String(booking.tipAmount) : "");
    setPaymentMethod(booking.paymentMethod || "cash");
    setAdminNotes(booking.adminNotes || "");
    setError(null);
    setSubmitting(false);
  }, [isOpen, booking]);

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

  const depositAmount = sanitizeNprAmount(depositInput);
  const finalPayment = sanitizeNprAmount(finalPaymentInput);
  const tipAmount = sanitizeNprAmount(tipInput);
  const totalWithTips = finalPayment + tipAmount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setError(null);
    setSubmitting(true);
    try {
      await onComplete({
        id: booking._id,
        depositAmount,
        depositStatus:
          depositAmount > 0
            ? booking.depositStatus === "forfeited" || booking.depositStatus === "refunded"
              ? booking.depositStatus
              : "paid"
            : "unpaid",
        finalPayment,
        tipAmount,
        paymentMethod,
        adminNotes: adminNotes.trim(),
      });
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not complete session."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && booking && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto"
          onClick={() => !submitting && onClose()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="complete-session-modal-title"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[92vh] bg-[#0c0d12] border border-white/15 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="p-6 border-b border-white/10 flex items-center justify-between gap-4 bg-zinc-950/70">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
                  <Banknote size={19} />
                </div>
                <div>
                  <h2
                    id="complete-session-modal-title"
                    className="font-serif text-xl text-white font-light"
                  >
                    Complete Session &amp; Record Payment
                  </h2>
                  <p className="text-[11px] font-sans text-white/50">
                    {booking.clientName} • {booking.requestedDate}
                    {formatBsShort(booking.requestedDate)
                      ? ` (${formatBsShort(booking.requestedDate)})`
                      : ""}{" "}
                    • {booking.preferredArtist || "Resident Artist"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                disabled={submitting}
                onClick={onClose}
                className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex-1 overflow-y-auto p-6 space-y-5 font-sans"
            >
              {error && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5"
                >
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* NPR Amounts Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="complete-deposit-input"
                    className="text-[10px] font-mono uppercase tracking-wider text-white/55 block"
                  >
                    Deposit (Rs.)
                  </label>
                  <input
                    id="complete-deposit-input"
                    type="number"
                    min={0}
                    step={100}
                    placeholder="0"
                    value={depositInput}
                    onChange={(e) => setDepositInput(e.target.value)}
                    className="w-full min-h-[44px] bg-black/70 border border-white/15 focus:border-[#C5A059] rounded-xl px-3.5 py-2 text-sm font-mono text-white placeholder:text-white/25 outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="complete-final-payment-input"
                    className="text-[10px] font-mono uppercase tracking-wider text-emerald-300 block font-semibold"
                  >
                    Final Payment (Rs.)
                  </label>
                  <input
                    id="complete-final-payment-input"
                    type="number"
                    min={0}
                    step={100}
                    placeholder="e.g. 25000"
                    value={finalPaymentInput}
                    onChange={(e) => setFinalPaymentInput(e.target.value)}
                    className="w-full min-h-[44px] bg-black/70 border border-emerald-500/40 focus:border-emerald-400 rounded-xl px-3.5 py-2 text-sm font-mono text-white placeholder:text-white/25 outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="complete-tip-input"
                    className="text-[10px] font-mono uppercase tracking-wider text-white/55 block"
                  >
                    Tips (Rs.)
                  </label>
                  <input
                    id="complete-tip-input"
                    type="number"
                    min={0}
                    step={100}
                    placeholder="0"
                    value={tipInput}
                    onChange={(e) => setTipInput(e.target.value)}
                    className="w-full min-h-[44px] bg-black/70 border border-white/15 focus:border-[#C5A059] rounded-xl px-3.5 py-2 text-sm font-mono text-white placeholder:text-white/25 outline-none"
                  />
                </div>
              </div>
              <p className="text-[11px] text-white/40 -mt-2 leading-relaxed">
                Enter total tattoo price in <strong className="text-white/70">Final Payment</strong> (same as your Excel ledger) so monthly 50% artist commission calculates automatically. Leave 0 for complimentary touch-ups.
              </p>

              {/* Payment Method Selector */}
              <div className="space-y-2">
                <label className="text-[10px] font-mono uppercase tracking-wider text-white/55 flex items-center gap-1.5">
                  <Wallet size={12} /> Payment Method
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_METHOD_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaymentMethod(opt.id)}
                      className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                        paymentMethod === opt.id
                          ? "bg-white text-black border-white font-bold"
                          : "bg-white/[0.03] text-white/65 border-white/10 hover:text-white hover:border-white/25"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label
                  htmlFor="complete-session-notes"
                  className="text-[10px] font-mono uppercase tracking-wider text-white/55 block"
                >
                  Session / Payment Notes (Optional)
                </label>
                <input
                  id="complete-session-notes"
                  type="text"
                  placeholder="e.g. Paid via eSewa QR, needs 2nd shading pass next week"
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  className="w-full min-h-[42px] bg-black/70 border border-white/15 focus:border-white/40 rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-white/25 outline-none"
                />
              </div>

              {/* Live Summary Strip */}
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between gap-4">
                <div className="flex flex-col">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-300/80">
                    Recorded Session Total (incl. Tips)
                  </span>
                  <span className="text-[11px] text-white/50">
                    {booking.clientEmail
                      ? "Aftercare guide email will also be sent to client."
                      : "Marks session completed in monthly settlement ledger."}
                  </span>
                </div>
                <span className="font-serif text-2xl text-emerald-300 shrink-0">
                  {formatNpr(totalWithTips)}
                </span>
              </div>

              {/* Actions */}
              <div className="pt-4 border-t border-white/10 flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-white/15 text-xs uppercase tracking-wider text-white/70 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="submit-complete-session"
                  className="min-h-[44px] px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 shadow-lg shadow-emerald-500/20"
                >
                  {submitting ? (
                    <>
                      <Sparkles size={14} className="animate-spin" />
                      <span>Completing...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={15} />
                      <span>Complete &amp; Save Payment</span>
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
