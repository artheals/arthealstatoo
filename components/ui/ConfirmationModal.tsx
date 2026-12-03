"use client";

import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, Trash2, Archive, RotateCcw, X, Sparkles } from "lucide-react";
import { useEffect } from "react";

export type ConfirmationVariant = "danger" | "archive" | "restore" | "gold" | "default";

interface ConfirmationModalProps {
  isOpen: boolean;
  title?: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmText?: string;
  cancelText?: string;
  variant?: ConfirmationVariant;
}

export default function ConfirmationModal({
  isOpen,
  title = "Confirm Action",
  message,
  onConfirm,
  onCancel,
  confirmText,
  cancelText = "Cancel",
  variant = "danger",
}: ConfirmationModalProps) {
  // Prevent scrolling when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  // Handle escape & enter keys
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) onCancel();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onCancel]);

  // Variant config for brand styling
  const config = {
    archive: {
      icon: <Archive size={20} className="text-[#C5A059]" />,
      iconBg: "bg-[#C5A059]/15 border border-[#C5A059]/30",
      confirmBtn: "bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:brightness-110 text-black shadow-lg shadow-[#C5A059]/20 font-bold",
      defaultConfirmText: "Archive Booking",
      hairline: "via-[#C5A059]/50",
    },
    restore: {
      icon: <RotateCcw size={20} className="text-emerald-400" />,
      iconBg: "bg-emerald-500/15 border border-emerald-500/30",
      confirmBtn: "bg-emerald-500 hover:bg-emerald-400 text-black shadow-lg shadow-emerald-500/20 font-bold",
      defaultConfirmText: "Restore Booking",
      hairline: "via-emerald-500/50",
    },
    danger: {
      icon: <Trash2 size={20} className="text-rose-400" />,
      iconBg: "bg-rose-500/15 border border-rose-500/30",
      confirmBtn: "bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-900/30 font-bold",
      defaultConfirmText: "Delete Permanently",
      hairline: "via-rose-500/50",
    },
    gold: {
      icon: <Sparkles size={20} className="text-[#C5A059]" />,
      iconBg: "bg-[#C5A059]/15 border border-[#C5A059]/30",
      confirmBtn: "bg-[#C5A059] hover:bg-[#D4AF37] text-black shadow-lg shadow-[#C5A059]/20 font-bold",
      defaultConfirmText: "Confirm",
      hairline: "via-[#C5A059]/50",
    },
    default: {
      icon: <AlertTriangle size={20} className="text-amber-400" />,
      iconBg: "bg-amber-500/15 border border-amber-500/30",
      confirmBtn: "bg-white/20 hover:bg-white/30 text-white font-bold",
      defaultConfirmText: "Confirm",
      hairline: "via-white/20",
    },
  }[variant] || {
    icon: <AlertTriangle size={20} className="text-amber-400" />,
    iconBg: "bg-amber-500/15 border border-amber-500/30",
    confirmBtn: "bg-white/20 hover:bg-white/30 text-white font-bold",
    defaultConfirmText: "Confirm",
    hairline: "via-white/20",
  };

  const finalConfirmText = confirmText || config.defaultConfirmText;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Scrim / Backdrop with luxury dark blur */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onCancel}
            className="fixed inset-0 z-[1000] bg-black/80 backdrop-blur-md"
            aria-hidden="true"
          />

          {/* Modal Container */}
          <div className="fixed inset-0 z-[1001] flex items-center justify-center p-4 sm:p-6 pointer-events-none">
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 15 }}
              transition={{
                type: "spring",
                damping: 26,
                stiffness: 320,
                duration: 0.24,
              }}
              role="dialog"
              aria-modal="true"
              className="relative w-full max-w-md bg-[#0d0d0d] border border-white/15 rounded-3xl shadow-2xl overflow-hidden pointer-events-auto flex flex-col"
            >
              {/* Luxury Hairline Glow */}
              <div className={`absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent ${config.hairline} to-transparent`} />

              {/* Header */}
              <div className="flex items-center justify-between px-6 py-5 border-b border-white/5">
                <div className="flex items-center gap-3.5">
                  <div className={`flex items-center justify-center w-11 h-11 rounded-2xl ${config.iconBg}`}>
                    {config.icon}
                  </div>
                  <div>
                    <h2 className="text-lg font-serif font-light text-white tracking-wide">
                      {title}
                    </h2>
                    <span className="text-[10px] text-white/40 uppercase tracking-widest font-sans">
                      Atelier Confirmation
                    </span>
                  </div>
                </div>
                <button
                  onClick={onCancel}
                  className="p-2 -mr-2 text-white/40 hover:text-white transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/5 cursor-pointer"
                  aria-label="Close modal"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Body */}
              <div className="px-6 py-6">
                <p className="text-white/70 text-sm font-sans font-light leading-relaxed">
                  {message}
                </p>
              </div>

              {/* Footer Buttons */}
              <div className="flex items-center justify-end gap-3 px-6 py-4 bg-black/40 border-t border-white/5 font-sans">
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-5 py-2.5 min-h-[44px] text-xs font-medium tracking-wider uppercase text-white/60 hover:text-white bg-transparent hover:bg-white/5 rounded-xl border border-white/10 transition-all active:scale-[0.98] cursor-pointer"
                >
                  {cancelText}
                </button>
                <button
                  type="button"
                  onClick={onConfirm}
                  data-testid="confirm-modal-action"
                  className={`px-6 py-2.5 min-h-[44px] text-xs uppercase tracking-wider rounded-xl transition-all active:scale-[0.98] cursor-pointer ${config.confirmBtn}`}
                >
                  {finalConfirmText}
                </button>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
