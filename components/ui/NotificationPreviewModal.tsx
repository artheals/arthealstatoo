"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Mail,
  MessageSquare,
  ExternalLink,
  Copy,
  Check,
  Sparkles,
  AlertCircle,
} from "lucide-react";
import {
  generateBookingConfirmedEmail,
  generateBookingCancelledEmail,
  generateRequestReceivedEmail,
  generateWhatsAppMessage,
  createWhatsAppWebLink,
} from "@/lib/notifications";
import type { Booking, SiteSettings } from "@/lib/supabase/queries";

interface NotificationPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: Booking | null;
  studioSettings: SiteSettings | null;
}

export default function NotificationPreviewModal({
  isOpen,
  onClose,
  booking,
  studioSettings,
}: NotificationPreviewModalProps) {
  const [activeTab, setActiveTab] = useState<"email" | "whatsapp">("email");
  const [copied, setCopied] = useState(false);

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

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard API unavailable or denied
    }
  };

  const studio = {
    studioName: studioSettings?.studioName || "Art Heals Tattoo Studio",
    phone: studioSettings?.phone || "+977 9800000000",
    email: studioSettings?.email || "Artheals.111@gmail.com",
    address: studioSettings?.address || "Thamel, Kathmandu, Nepal",
    googleMapsUrl:
      studioSettings?.googleMapsUrl ||
      "https://www.google.com/maps/place/Art+Heals.+Tattoo+and+Gallery/",
  };

  const bookingData = booking
    ? {
        bookingRef: booking.bookingRef || "AH-REF",
        clientName: booking.clientName,
        clientEmail: booking.clientEmail,
        clientPhone: booking.clientPhone,
        requestedDate: booking.requestedDate,
        requestedTimeSlot: booking.requestedTimeSlot,
        preferredArtist: booking.preferredArtist,
        placement: booking.placement,
        size: booking.size,
        concept: booking.concept,
      }
    : null;

  const eventType: "confirmed" | "cancelled" | "received" =
    booking?.status === "confirmed" || booking?.status === "completed"
      ? "confirmed"
      : booking?.status === "cancelled"
      ? "cancelled"
      : "received";

  const emailRes = bookingData
    ? eventType === "confirmed"
      ? generateBookingConfirmedEmail(bookingData, studio)
      : eventType === "cancelled"
      ? generateBookingCancelledEmail(bookingData, studio)
      : generateRequestReceivedEmail(bookingData, studio)
    : null;

  const whatsappText = bookingData
    ? generateWhatsAppMessage(eventType, bookingData, studio)
    : "";

  const whatsappLink = booking
    ? createWhatsAppWebLink(booking.clientPhone, whatsappText)
    : "";

  return (
    <AnimatePresence>
      {isOpen && booking && emailRes && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-6 bg-black/80 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="notification-preview-title"
            onClick={(e) => e.stopPropagation()}
            className="bg-zinc-950 border border-white/15 rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Header */}
            <div className="p-6 md:p-8 border-b border-white/10 flex justify-between items-center bg-white/[0.02]">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[9px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                    <Sparkles size={11} /> Preview Engine • No Email Sent
                  </span>
                  <span className="font-mono text-xs text-white/40">{booking.bookingRef}</span>
                </div>
                <h3
                  id="notification-preview-title"
                  className="font-serif text-2xl font-light text-white"
                >
                  Client Notification <span className="italic">Preview</span>
                </h3>
                <p className="text-white/40 text-xs font-sans">
                  Recipient: {booking.clientName}{" "}
                  {booking.clientEmail ? `(${booking.clientEmail})` : "(No email on file)"}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close notification preview"
                className="text-white/40 hover:text-white p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Sub-navigation Tabs */}
            <div className="flex border-b border-white/10 px-6 pt-3 gap-3 bg-black/40">
              <button
                type="button"
                onClick={() => setActiveTab("email")}
                className={`flex items-center gap-2 px-5 py-3 rounded-t-xl font-sans text-xs tracking-widest uppercase transition-all cursor-pointer ${
                  activeTab === "email"
                    ? "bg-zinc-900 text-white border-t border-x border-white/15 font-semibold"
                    : "text-white/40 hover:text-white"
                }`}
              >
                <Mail size={15} />
                <span>Branded Email</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("whatsapp")}
                className={`flex items-center gap-2 px-5 py-3 rounded-t-xl font-sans text-xs tracking-widest uppercase transition-all cursor-pointer ${
                  activeTab === "whatsapp"
                    ? "bg-zinc-900 text-white border-t border-x border-white/15 font-semibold"
                    : "text-white/40 hover:text-white"
                }`}
              >
                <MessageSquare size={15} />
                <span>WhatsApp Message</span>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 md:p-8 bg-zinc-900/60">
              {activeTab === "email" && (
                <div className="flex flex-col gap-5">
                  <div className="bg-black/60 border border-white/10 p-4 rounded-xl flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 truncate">
                      <span className="text-white/40 uppercase tracking-wider text-[10px]">
                        Subject:
                      </span>
                      <span className="text-white font-medium truncate">{emailRes.subject}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyText(emailRes.subject)}
                      className="text-white/40 hover:text-white text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer flex-shrink-0 ml-4"
                    >
                      {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                      <span>{copied ? "Copied" : "Copy"}</span>
                    </button>
                  </div>

                  {/* Strictly sandboxed HTML Iframe Preview */}
                  <div className="border border-white/10 rounded-2xl overflow-hidden bg-black shadow-inner">
                    <iframe
                      title="Email Preview"
                      srcDoc={emailRes.html}
                      className="w-full h-[380px] border-0"
                      sandbox=""
                    />
                  </div>

                  <div className="bg-white/5 border border-white/10 p-4 rounded-xl flex items-center gap-3 text-xs text-white/50">
                    <AlertCircle size={16} className="text-amber-400 flex-shrink-0" />
                    <span>
                      Configure <code className="text-white bg-black/60 px-2 py-0.5 rounded font-mono">RESEND_API_KEY</code> and <code className="text-white bg-black/60 px-2 py-0.5 rounded font-mono">RESEND_FROM_EMAIL</code> in Vercel to send live emails on booking approval or decline.
                    </span>
                  </div>
                </div>
              )}

              {activeTab === "whatsapp" && (
                <div className="flex flex-col gap-6">
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-white/60 font-sans">
                      Target Phone:{" "}
                      <strong className="text-white font-mono">
                        {booking.clientPhone || "(No phone entered by client)"}
                      </strong>
                    </span>
                    {whatsappLink && (
                      <a
                        href={whatsappLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-emerald-500 hover:bg-emerald-400 text-black px-4 py-2 rounded-xl font-sans text-xs tracking-wider uppercase font-bold flex items-center gap-2 transition-all cursor-pointer shadow-lg"
                      >
                        <ExternalLink size={13} />
                        <span>Open in WhatsApp</span>
                      </a>
                    )}
                  </div>

                  <div className="bg-[#0b141a] border border-white/10 p-6 rounded-2xl flex flex-col gap-4 font-sans max-w-lg mx-auto w-full shadow-xl relative">
                    <div className="flex items-center gap-3 pb-3 border-b border-white/10">
                      <div className="w-10 h-10 rounded-full bg-emerald-600 flex items-center justify-center font-bold text-white text-sm">
                        AH
                      </div>
                      <div className="flex flex-col">
                        <span className="text-white text-sm font-medium">
                          {studio.studioName}
                        </span>
                        <span className="text-[10px] text-emerald-400">
                          Verified Atelier Account
                        </span>
                      </div>
                    </div>

                    <div className="bg-[#202c33] text-white p-4 rounded-xl rounded-tl-none text-xs leading-relaxed whitespace-pre-line font-light shadow-md">
                      {whatsappText}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleCopyText(whatsappText)}
                        className="text-white/40 hover:text-white text-[10px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                      >
                        {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                        <span>{copied ? "Message Copied" : "Copy Message"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 md:p-6 border-t border-white/10 flex justify-end bg-black/60">
              <button
                type="button"
                onClick={onClose}
                className="bg-white text-black px-6 py-2.5 rounded-xl font-sans text-xs tracking-widest uppercase font-bold hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
