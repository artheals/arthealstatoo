"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Suspense, useState, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Upload,
  X,
  AlertCircle,
  ShieldCheck,
  RefreshCw,
  MessageSquare,
  ChevronRight,
  Sparkles,
  MapPin,
  ExternalLink,
  Calendar,
  Copy,
  Check,
  Download,
} from "lucide-react";
import {
  getAllArtists,
  getSiteSettings,
  type Artist,
  type SiteSettings,
} from "@/lib/supabase/queries";
import {
  getStudioDateString,
  formatDateLabel,
  MAX_ADVANCE_BOOKING_DAYS,
  buildBookingCalendarData,
} from "@/lib/slots";
import {
  validateClientImageFile,
  optimizeImageForUpload,
  MAX_SERVER_IMAGE_BYTES,
  formatFileBytes,
} from "@/lib/image-optimize";
import StudioStatusBadge from "@/components/StudioStatusBadge";
import StudioLocationMap, { resolveStudioMapsUrl } from "@/components/StudioLocationMap";

interface SlotItem {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
  available: boolean;
  capacity: number;
  bookedCount: number;
  remainingChairs?: number;
  unavailableReason?: "passed" | "artist_booked" | "studio_full" | null;
}

const SIZE_OPTIONS = [
  "Small (<10cm)",
  "Medium (10–15cm)",
  "Large (15–20cm)",
  "Full Day / Sleeve",
];

const PLACEMENT_OPTIONS = [
  "Forearm",
  "Upper Arm",
  "Chest / Ribs",
  "Back",
  "Leg / Calf",
  "Collarbone",
  "Wrist / Hand",
];

function InquireBookingContent() {
  const searchParams = useSearchParams();
  const initialArtistParam = (searchParams.get("artist") || "").trim();

  const [artists, setArtists] = useState<Artist[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);

  // Form State
  const [selectedArtist, setSelectedArtist] = useState(initialArtistParam || "Any Resident");
  const [concept, setConcept] = useState("");
  const [placement, setPlacement] = useState("");
  const [size, setSize] = useState("");
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [referencePreview, setReferencePreview] = useState<string | null>(null);
  const [referenceNote, setReferenceNote] = useState("");
  const [referenceError, setReferenceError] = useState("");
  const [isOptimizingRef, setIsOptimizingRef] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedSlot, setSelectedSlot] = useState<string>("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [healthNotes, setHealthNotes] = useState("");

  // Slots & Availability State
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [availableSlots, setAvailableSlots] = useState<SlotItem[]>([]);
  const [dayClosedReason, setDayClosedReason] = useState<string | null>(null);

  // Submission State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingResult, setBookingResult] = useState<{
    bookingRef: string;
    notification?: Record<string, unknown>;
  } | null>(null);
  const [submitError, setSubmitError] = useState("");
  const [validationError, setValidationError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLDivElement>(null);

  // Load artists & studio settings on mount
  useEffect(() => {
    getAllArtists()
      .then((data) => {
        if (data && data.length > 0) {
          setArtists(data);
          if (initialArtistParam) {
            const match = data.find(
              (a) => a.name.trim().toLowerCase() === initialArtistParam.toLowerCase()
            );
            if (match) setSelectedArtist(match.name);
          }
        }
      })
      .catch(() => {});

    getSiteSettings(false)
      .then((data) => {
        if (data) setSiteSettings(data);
      })
      .catch(() => {});
  }, [initialArtistParam]);

  // Fetch artist-aware live slots whenever selectedDate OR selectedArtist changes
  useEffect(() => {
    if (!selectedDate) {
      setAvailableSlots([]);
      setDayClosedReason(null);
      return;
    }

    let active = true;
    setSlotsLoading(true);
    setDayClosedReason(null);

    const params = new URLSearchParams({ date: selectedDate });
    if (selectedArtist && selectedArtist !== "Any Resident") {
      params.set("artist", selectedArtist);
    }

    fetch(`/api/booking/available-slots?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data.isClosed) {
          setDayClosedReason(data.reason || "Studio is closed on this date");
          setAvailableSlots([]);
          setSelectedSlot("");
        } else {
          const nextSlots: SlotItem[] = data.slots || [];
          setAvailableSlots(nextSlots);
          // Preserve currently selected slot only if it remains open for this artist
          setSelectedSlot((prev) =>
            nextSlots.some((s) => s.label === prev && s.available) ? prev : ""
          );
        }
      })
      .catch((err) => {
        if (!active) return;
        console.error("Error fetching slots:", err);
        setDayClosedReason("Unable to verify slots. Please try selecting another date.");
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedDate, selectedArtist]);

  // Revoke object URL on unmount
  useEffect(() => {
    return () => {
      if (referencePreview && referencePreview.startsWith("blob:")) {
        URL.revokeObjectURL(referencePreview);
      }
    };
  }, [referencePreview]);

  // Handle reference image selection with client validation + WebP auto-optimization
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    setReferenceError("");

    const check = validateClientImageFile(rawFile);
    if (!check.ok) {
      setReferenceError(check.error);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setIsOptimizingRef(true);
    try {
      const optimized = await optimizeImageForUpload(rawFile, {
        maxDimension: 1400,
        quality: 0.85,
      });
      if (optimized.file.size > MAX_SERVER_IMAGE_BYTES) {
        setReferenceError("Reference image exceeds 10 MB limit. Please select a smaller photo.");
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }

      setReferenceFile(optimized.file);
      setReferenceNote(
        optimized.wasOptimized
          ? `${formatFileBytes(optimized.originalBytes)} → ${formatFileBytes(optimized.optimizedBytes)} WebP`
          : formatFileBytes(optimized.optimizedBytes)
      );
      setReferencePreview((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return URL.createObjectURL(optimized.file);
      });
    } finally {
      setIsOptimizingRef(false);
    }
  };

  const removeReferenceFile = () => {
    setReferenceFile(null);
    setReferenceNote("");
    setReferenceError("");
    if (referencePreview) {
      URL.revokeObjectURL(referencePreview);
      setReferencePreview(null);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError("");
    setSubmitError("");

    if (!name.trim()) {
      setValidationError("Please enter your name.");
      return;
    }

    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email)) {
      setValidationError("Please enter a valid email address.");
      return;
    }

    if (!selectedDate) {
      setValidationError("Please select your preferred appointment date.");
      return;
    }

    if (!selectedSlot) {
      setValidationError("Please select an available session time slot.");
      return;
    }

    setIsSubmitting(true);

    try {
      const fd = new FormData();
      fd.append("name", name.trim());
      fd.append("email", email.trim());
      fd.append("phone", phone.trim());
      fd.append("date", selectedDate);
      fd.append("slot", selectedSlot);
      fd.append("artist", selectedArtist);
      fd.append("placement", placement.trim() || "Consult in Studio");
      fd.append("size", size.trim() || "Consult in Studio");
      fd.append("concept", concept.trim() || "Tattoo consultation with artist");
      if (healthNotes.trim()) {
        fd.append("healthNotes", healthNotes.trim());
      }
      if (referenceFile) {
        fd.append("referenceImage", referenceFile);
      }

      const res = await fetch("/api/booking/create", {
        method: "POST",
        body: fd,
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setBookingResult({
          bookingRef: data.bookingRef,
          notification: data.notification,
        });
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        setSubmitError(data.error || "Could not complete booking request. Please check your details.");
      }
    } catch {
      setSubmitError("Network error. Please try again or reach out on WhatsApp directly.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const todayStr = getStudioDateString(0);
  const maxDateStr = getStudioDateString(MAX_ADVANCE_BOOKING_DAYS);
  const tomorrowStr = getStudioDateString(1);
  const dayPlus2Str = getStudioDateString(2);
  const dayPlus3Str = getStudioDateString(3);

  const calendarData = bookingResult
    ? buildBookingCalendarData({
        bookingRef: bookingResult.bookingRef,
        date: selectedDate,
        slotLabel: selectedSlot,
        artist: selectedArtist,
        studioName: siteSettings?.studioName || "Art Heals Tattoo Studio",
        address: siteSettings?.address || "Thamel, Kathmandu, Nepal",
        placement: placement || undefined,
      })
    : null;

  const handleDownloadIcs = () => {
    if (!calendarData) return;
    const blob = new Blob([calendarData.icsContent], {
      type: "text/calendar;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = calendarData.icsFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyBookingRef = async () => {
    if (!bookingResult?.bookingRef) return;
    try {
      await navigator.clipboard.writeText(bookingResult.bookingRef);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  // Shortcut date chips (Kathmandu local time consistent across labels & ISO values)
  const quickDates = [
    { label: "Today", date: todayStr },
    { label: "Tomorrow", date: tomorrowStr },
    { label: formatDateLabel(dayPlus2Str), date: dayPlus2Str },
    { label: formatDateLabel(dayPlus3Str), date: dayPlus3Str },
  ];

  // WhatsApp quick chat link helper
  const studioPhone = siteSettings?.phone?.replace(/[^0-9+]/g, "") || "+9779800000000";
  const studioMapsUrl = resolveStudioMapsUrl(siteSettings);
  const whatsappUrl = bookingResult
    ? `https://wa.me/${studioPhone.replace("+", "")}?text=${encodeURIComponent(
        `Hello Art Heals Studio! I just submitted appointment request Ref: ${bookingResult.bookingRef} for ${name} on ${selectedDate} (${selectedSlot}). Looking forward to discussing the design!`
      )}`
    : "";

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-28 md:pt-36 pb-20 font-sans">
      <AnimatePresence mode="wait">
        {/* ==================================================================== */}
        {/* CONFIRMATION VIEW (AFTER SUBMISSION)                                 */}
        {/* ==================================================================== */}
        {bookingResult ? (
          <motion.div
            key="confirmed-receipt"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="flex flex-col items-center justify-center gap-8 py-8 text-center"
          >
            <div className="w-20 h-20 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shadow-[0_0_30px_rgba(16,185,129,0.2)]">
              <CheckCircle2 size={42} />
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-sans text-[10px] tracking-[0.4em] uppercase text-emerald-400 font-semibold">
                Request Received • Atelier Confirmed
              </span>
              <h1 className="text-4xl md:text-5xl font-serif text-white/95">
                Session <span className="italic">Requested.</span>
              </h1>
              <div className="inline-flex items-center gap-2 bg-white/5 border border-white/10 pl-5 pr-2 py-1.5 rounded-full text-xs font-mono text-white/90 self-center mt-3">
                <span className="text-white/40">Booking Ref:</span>
                <span className="text-emerald-400 font-bold">{bookingResult.bookingRef}</span>
                <button
                  type="button"
                  onClick={() => void handleCopyBookingRef()}
                  aria-label="Copy booking reference"
                  className="ml-1 p-1.5 rounded-full hover:bg-white/10 text-white/60 hover:text-white transition-colors cursor-pointer"
                >
                  {copiedRef ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                </button>
              </div>
            </div>

            {/* Receipt Summary Card */}
            <div className="w-full bg-white/[0.03] border border-white/10 p-6 md:p-8 rounded-3xl text-left flex flex-col gap-3 text-xs font-sans shadow-2xl">
              <div className="flex justify-between py-2 border-b border-white/5">
                <span className="text-white/40">Client Name</span>
                <span className="text-white font-medium">{name}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-white/5">
                <span className="text-white/40">Preferred Artist</span>
                <span className="text-white font-medium">{selectedArtist}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-white/5">
                <span className="text-white/40">Session Date</span>
                <span className="text-white font-medium">
                  {formatDateLabel(selectedDate, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-white/5">
                <span className="text-white/40">Time Window</span>
                <span className="text-white font-medium">{selectedSlot}</span>
              </div>
              {(placement || size) && (
                <div className="flex justify-between py-2 border-b border-white/5 gap-4">
                  <span className="text-white/40">Placement &amp; Size</span>
                  <span className="text-white font-medium text-right">
                    {[placement, size].filter(Boolean).join(" • ")}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center py-2 gap-4">
                <span className="text-white/40">Studio Location</span>
                <span className="text-white font-medium text-right">
                  {siteSettings?.address || "Thamel, Kathmandu, Nepal"}
                </span>
              </div>
            </div>

            {/* Add to Calendar Actions (Reduces No-Shows) */}
            {calendarData && (
              <div className="w-full bg-white/[0.02] border border-white/10 p-5 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 text-left">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-white/80 shrink-0">
                    <Calendar size={18} />
                  </div>
                  <div>
                    <h4 className="font-serif text-base text-white">Save to Your Calendar</h4>
                    <p className="text-white/45 text-[11px] font-light">
                      Keep your Kathmandu session time &amp; Thamel studio address handy.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={calendarData.googleCalendarUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 border border-white/20 hover:border-white bg-white/5 hover:bg-white/10 text-white px-4 py-2.5 min-h-[40px] rounded-full font-sans text-[10px] tracking-widest uppercase font-semibold transition-colors cursor-pointer"
                  >
                    <span>Google Calendar</span>
                    <ExternalLink size={11} />
                  </a>
                  <button
                    type="button"
                    onClick={handleDownloadIcs}
                    className="inline-flex items-center gap-1.5 border border-white/20 hover:border-white bg-white/5 hover:bg-white/10 text-white px-4 py-2.5 min-h-[40px] rounded-full font-sans text-[10px] tracking-widest uppercase font-semibold transition-colors cursor-pointer"
                  >
                    <Download size={12} />
                    <span>Apple / .ICS</span>
                  </button>
                </div>
              </div>
            )}

            {/* Direct WhatsApp Follow-up CTA */}
            <div className="w-full bg-emerald-500/10 border border-emerald-500/20 p-6 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 text-left">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                  <MessageSquare size={20} />
                </div>
                <div>
                  <h4 className="font-serif text-base text-white">Direct WhatsApp Consultation</h4>
                  <p className="text-white/50 text-[11px] font-light">
                    Send your booking reference directly to our artist desk for rapid confirmation.
                  </p>
                </div>
              </div>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-emerald-500 hover:bg-emerald-400 text-black px-6 py-3 rounded-full font-sans text-xs uppercase font-bold tracking-wider transition-all whitespace-nowrap shrink-0 shadow-lg shadow-emerald-500/20"
              >
                Chat on WhatsApp
              </a>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
              <a
                href={studioMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-white hover:bg-zinc-200 text-black px-7 py-3.5 min-h-[44px] rounded-full font-sans text-xs tracking-widest uppercase font-bold transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <MapPin size={14} />
                <span>Get Directions</span>
              </a>
              <Link
                href="/"
                className="bg-white/10 hover:bg-white/20 text-white px-7 py-3.5 min-h-[44px] rounded-full font-sans text-xs tracking-widest uppercase transition-colors inline-flex items-center cursor-pointer"
              >
                Return to Homepage
              </Link>
              <Link
                href="/gallery"
                className="border border-white/20 text-white px-7 py-3.5 min-h-[44px] rounded-full font-sans text-xs tracking-widest uppercase hover:border-white transition-colors inline-flex items-center cursor-pointer"
              >
                Explore Gallery
              </Link>
            </div>
          </motion.div>
        ) : (
          /* ==================================================================== */
          /* CLEAN, CENTERED SINGLE-COLUMN BOOKING FORM                           */
          /* ==================================================================== */
          <motion.div
            key="streamlined-form"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex flex-col gap-8 md:gap-10"
            ref={formRef}
          >
            {/* Header Title */}
            <div className="flex flex-col gap-3 text-center">
              <span className="font-sans text-[10px] uppercase tracking-[0.35em] text-emerald-400 font-semibold">
                Online Session Request • Kathmandu
              </span>
              <h1 className="text-4xl md:text-5xl font-serif text-white/95">
                Reserve Your <span className="italic">Session.</span>
              </h1>
              <p className="text-white/40 font-light text-sm max-w-lg mx-auto leading-relaxed">
                Connect directly with Art Heals masters. Share your concept, choose your timing, and our artists will prepare your custom sacred artwork.
              </p>
            </div>

            {/* Validation & Error Alerts */}
            {(validationError || submitError) && (
              <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 p-4 rounded-2xl text-xs flex items-center gap-3">
                <AlertCircle size={18} className="shrink-0 text-rose-400" />
                <span>{validationError || submitError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-8">
              {/* -------------------------------------------------------------- */}
              {/* STEP 1: ARTIST & TATTOO CONCEPT                                */}
              {/* -------------------------------------------------------------- */}
              <div className="bg-white/[0.02] border border-white/10 p-6 md:p-8 rounded-3xl flex flex-col gap-6">
                <div className="flex items-center gap-3 pb-3 border-b border-white/5">
                  <span className="w-6 h-6 rounded-full bg-white/10 text-white flex items-center justify-center font-mono text-xs">
                    1
                  </span>
                  <h2 className="font-serif text-xl text-white/90">Artist & Tattoo Concept</h2>
                </div>

                {/* Artist Selection Chips */}
                <div className="flex flex-col gap-2.5">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                    Preferred Master
                  </label>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedArtist("Any Resident")}
                      className={`px-4 py-2.5 rounded-xl border text-xs transition-all cursor-pointer flex items-center gap-2 ${
                        selectedArtist === "Any Resident"
                          ? "border-white bg-white text-black font-semibold shadow-md"
                          : "border-white/10 text-white/70 hover:border-white/25 bg-black/40"
                      }`}
                    >
                      <span>Any Resident Master</span>
                    </button>

                    {artists.map((artist) => (
                      <button
                        key={artist._id}
                        type="button"
                        onClick={() => setSelectedArtist(artist.name)}
                        className={`px-4 py-2.5 rounded-xl border text-xs transition-all cursor-pointer flex items-center gap-2 ${
                          selectedArtist === artist.name
                            ? "border-white bg-white text-black font-semibold shadow-md"
                            : "border-white/10 text-white/70 hover:border-white/25 bg-black/40"
                        }`}
                      >
                        <span>{artist.name}</span>
                        {artist.specialty && (
                          <span className={`text-[10px] ${selectedArtist === artist.name ? "text-black/60" : "text-white/40"}`}>
                            • {artist.specialty}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Concept Description */}
                <div className="flex flex-col gap-2">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                    Tattoo Concept & Ideas
                  </label>
                  <textarea
                    rows={3}
                    className="bg-black/40 border border-white/10 rounded-xl p-4 focus:border-white/40 transition-colors text-sm outline-none font-light placeholder:text-white/20 text-white"
                    placeholder="Describe what you'd like tattooed (motifs, fine-line, floral, sacred geometry, cover-up)..."
                    value={concept}
                    onChange={(e) => setConcept(e.target.value)}
                  />
                </div>

                {/* Anatomical Placement */}
                <div className="flex flex-col gap-2.5">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                    Body Placement
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {PLACEMENT_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setPlacement(opt)}
                        className={`text-xs px-3.5 py-1.5 rounded-full border transition-all cursor-pointer ${
                          placement === opt
                            ? "bg-white text-black border-white font-semibold shadow-md"
                            : "border-white/10 text-white/60 hover:border-white/25 bg-black/30"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  <input
                    value={placement}
                    onChange={(e) => setPlacement(e.target.value)}
                    className="bg-black/40 border border-white/10 focus:border-white/40 rounded-xl px-4 py-2.5 text-xs font-sans outline-none transition-colors text-white placeholder:text-white/20 mt-1"
                    placeholder="Or type specific placement (e.g. Right inner wrist, Rib cage)..."
                  />
                </div>

                {/* Estimated Size Pills */}
                <div className="flex flex-col gap-2.5">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                    Approximate Size
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SIZE_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSize(size === opt ? "" : opt)}
                        className={`text-xs px-3 py-2.5 min-h-[42px] rounded-xl border transition-colors cursor-pointer text-center ${
                          size === opt
                            ? "bg-white text-black border-white font-semibold shadow-md"
                            : "border-white/10 text-white/65 hover:border-white/30 bg-black/30"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Reference Photo Upload */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex justify-between items-center">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                      Reference Photo / Sketch (Optional)
                    </label>
                    <div className="flex items-center gap-3">
                      {referenceNote && (
                        <span className="font-mono text-[10px] text-emerald-400">
                          {referenceNote}
                        </span>
                      )}
                      {referenceFile && (
                        <button
                          type="button"
                          onClick={removeReferenceFile}
                          className="text-[10px] text-red-400 hover:text-red-300 uppercase tracking-widest flex items-center gap-1 cursor-pointer"
                        >
                          <X size={12} /> Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {!referencePreview ? (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border border-dashed border-white/15 hover:border-white/35 transition-colors rounded-2xl p-5 flex flex-col items-center justify-center gap-1.5 cursor-pointer bg-white/[0.01] hover:bg-white/[0.03]"
                    >
                      {isOptimizingRef ? (
                        <RefreshCw size={16} className="animate-spin text-emerald-400" />
                      ) : (
                        <Upload size={16} className="text-white/40" />
                      )}
                      <span className="text-xs text-white/70">
                        {isOptimizingRef ? "Optimizing photo to WebP..." : "Click or drop reference image here"}
                      </span>
                      <span className="text-[10px] text-white/30 uppercase tracking-wider">
                        JPG, PNG, WebP (auto-compressed for fast upload)
                      </span>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={(e) => void handleFileSelect(e)}
                        className="hidden"
                      />
                    </div>
                  ) : (
                    <div className="relative w-full h-36 rounded-xl overflow-hidden border border-white/20 bg-black">
                      <Image
                        src={referencePreview}
                        alt="Tattoo reference"
                        fill
                        className="object-contain"
                      />
                      <div className="absolute bottom-2 left-2 bg-black/80 backdrop-blur-md border border-white/10 px-2.5 py-1 rounded-md text-[10px] text-white/80 truncate max-w-[80%]">
                        {referenceFile?.name}
                      </div>
                    </div>
                  )}

                  {referenceError && (
                    <p className="text-xs text-rose-400 font-sans">{referenceError}</p>
                  )}
                </div>
              </div>

              {/* -------------------------------------------------------------- */}
              {/* STEP 2: SESSION DATE & TIME WINDOW                             */}
              {/* -------------------------------------------------------------- */}
              <div className="bg-white/[0.02] border border-white/10 p-6 md:p-8 rounded-3xl flex flex-col gap-6">
                <div className="flex items-center gap-3 pb-3 border-b border-white/5">
                  <span className="w-6 h-6 rounded-full bg-white/10 text-white flex items-center justify-center font-mono text-xs">
                    2
                  </span>
                  <h2 className="font-serif text-xl text-white/90">Preferred Date & Timing</h2>
                </div>

                {/* Compact Date Picker */}
                <div className="flex flex-col gap-3">
                  <div className="flex justify-between items-center">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                      Appointment Date *
                    </label>
                    <span className="text-[10px] text-white/30">
                      Hours: {siteSettings?.hours || "10:00 – 20:00 Daily"}
                    </span>
                  </div>

                  {/* Quick Shortcut Dates */}
                  <div className="flex flex-wrap gap-2">
                    {quickDates.map((q) => (
                      <button
                        key={q.date}
                        type="button"
                        onClick={() => setSelectedDate(q.date)}
                        className={`text-xs px-3.5 py-1.5 rounded-full border transition-all cursor-pointer ${
                          selectedDate === q.date
                            ? "bg-white text-black border-white font-semibold shadow-md"
                            : "border-white/10 text-white/60 hover:border-white/25 bg-black/30"
                        }`}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>

                  {/* Date Input */}
                  <div className="relative">
                    <input
                      type="date"
                      min={todayStr}
                      max={maxDateStr}
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="w-full bg-black/60 border border-white/15 focus:border-white/50 rounded-xl px-4 py-3 text-sm font-sans outline-none transition-colors text-white cursor-pointer [color-scheme:dark]"
                    />
                  </div>
                </div>

                {/* Available Slots */}
                <div className="flex flex-col gap-3 pt-2">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40 flex items-center gap-2">
                    <Clock size={12} />
                    <span>Available Session Slots *</span>
                  </label>

                  {!selectedDate ? (
                    <p className="text-xs text-white/30 italic py-2">
                      Please pick an appointment date above to view open slots.
                    </p>
                  ) : slotsLoading ? (
                    <div className="flex items-center gap-2.5 text-xs text-white/50 py-3">
                      <RefreshCw size={14} className="animate-spin text-emerald-400" />
                      <span>Checking studio availability...</span>
                    </div>
                  ) : dayClosedReason ? (
                    <div className="p-4 border border-amber-500/20 bg-amber-500/5 text-amber-300 rounded-xl text-xs flex items-center gap-2.5">
                      <AlertCircle size={16} className="shrink-0" />
                      <span>{dayClosedReason}</span>
                    </div>
                  ) : availableSlots.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {availableSlots.map((slot) => {
                        const isSelected = selectedSlot === slot.label;
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            disabled={!slot.available}
                            onClick={() => setSelectedSlot(slot.label)}
                            className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                              !slot.available
                                ? "opacity-30 border-white/5 bg-transparent cursor-not-allowed"
                                : isSelected
                                ? "bg-white text-black border-white font-semibold shadow-md"
                                : "border-white/10 hover:border-white/30 bg-black/40 text-white/80"
                            }`}
                          >
                            <span className="text-xs font-mono">{slot.label}</span>
                            {slot.available ? (
                              <span
                                className={`text-[10px] uppercase font-bold tracking-wider ${
                                  isSelected ? "text-emerald-700" : "text-emerald-400"
                                }`}
                              >
                                Open
                              </span>
                            ) : (
                              <span className="text-[10px] text-white/40 uppercase">
                                {slot.unavailableReason === "passed"
                                  ? "Passed"
                                  : slot.unavailableReason === "artist_booked"
                                  ? "Artist Booked"
                                  : "Studio Full"}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-amber-300/80">
                      No slots available for this date. Please pick an alternative date.
                    </p>
                  )}
                </div>
              </div>

              {/* -------------------------------------------------------------- */}
              {/* STEP 3: CLIENT CONTACT                                         */}
              {/* -------------------------------------------------------------- */}
              <div className="bg-white/[0.02] border border-white/10 p-6 md:p-8 rounded-3xl flex flex-col gap-5">
                <div className="flex items-center gap-3 pb-3 border-b border-white/5">
                  <span className="w-6 h-6 rounded-full bg-white/10 text-white flex items-center justify-center font-mono text-xs">
                    3
                  </span>
                  <h2 className="font-serif text-xl text-white/90">Your Contact Details</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                      Full Name *
                    </label>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="bg-black/40 border border-white/10 focus:border-white/40 rounded-xl px-4 py-3 text-sm font-sans outline-none transition-colors text-white placeholder:text-white/20"
                      placeholder="Your full name"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                      Email Address *
                    </label>
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="bg-black/40 border border-white/10 focus:border-white/40 rounded-xl px-4 py-3 text-sm font-sans outline-none transition-colors text-white placeholder:text-white/20"
                      placeholder="name@example.com"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                      Phone / WhatsApp (Recommended)
                    </label>
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="bg-black/40 border border-white/10 focus:border-white/40 rounded-xl px-4 py-3 text-sm font-sans outline-none transition-colors text-white placeholder:text-white/20"
                      placeholder="+977 9800000000"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                      Notes / Questions (Optional)
                    </label>
                    <input
                      value={healthNotes}
                      onChange={(e) => setHealthNotes(e.target.value)}
                      className="bg-black/40 border border-white/10 focus:border-white/40 rounded-xl px-4 py-3 text-sm font-light outline-none transition-colors text-white placeholder:text-white/20"
                      placeholder="First tattoo, allergies, questions..."
                    />
                  </div>
                </div>
              </div>

              {/* Submit CTA & Transparency */}
              <div className="flex flex-col gap-4 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`w-full bg-white hover:bg-zinc-200 text-black py-4 px-6 rounded-2xl font-sans text-xs tracking-widest uppercase font-bold transition-all shadow-[0_0_25px_rgba(255,255,255,0.15)] flex items-center justify-center gap-2 cursor-pointer ${
                    isSubmitting ? "opacity-70 cursor-not-allowed" : "hover:scale-[1.01]"
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw size={15} className="animate-spin" />
                      <span>Dispatching Request...</span>
                    </>
                  ) : (
                    <>
                      <span>Submit Booking Request</span>
                      <ChevronRight size={16} />
                    </>
                  )}
                </button>

                {/* Trust Assurances */}
                <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[11px] text-white/40 pt-1">
                  <div className="flex items-center gap-1.5">
                    <Sparkles size={13} className="text-emerald-400" />
                    <span>Free Consultation • No Upfront Fee</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck size={13} className="text-emerald-400" />
                    <span>100% Sterile Equipment</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MessageSquare size={13} className="text-white/60" />
                    <span>Direct WhatsApp Review</span>
                  </div>
                </div>
              </div>
            </form>

            {/* Walk-In & Studio Location Card */}
            <section className="mt-14 bg-white/[0.02] border border-white/10 rounded-3xl overflow-hidden">
              <div className="p-6 md:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10">
                <div className="flex flex-col gap-2">
                  <StudioStatusBadge
                    openTime={siteSettings?.openTime}
                    closeTime={siteSettings?.closeTime}
                    isTemporarilyClosed={siteSettings?.isTemporarilyClosed}
                    closureReason={siteSettings?.closureReason}
                    closedDays={siteSettings?.closedDays}
                  />
                  <h2 className="font-serif text-2xl text-white">
                    Prefer to Walk In? <span className="italic">Find Us in Thamel.</span>
                  </h2>
                  <p className="text-xs text-white/55 font-sans">
                    {siteSettings?.address || "Thamel, Kathmandu, Nepal"} &middot;{" "}
                    {siteSettings?.hours || "10:00 – 20:00 Daily"}
                  </p>
                </div>

                <a
                  href={studioMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 border border-white/20 hover:border-white bg-white/5 hover:bg-white/10 text-white px-5 py-3 min-h-[44px] rounded-xl font-sans text-[10px] tracking-[0.25em] uppercase font-semibold transition-colors shrink-0 cursor-pointer"
                >
                  <span>Get Directions</span>
                  <ExternalLink size={12} />
                </a>
              </div>

              <StudioLocationMap
                settings={siteSettings}
                className="h-[240px] sm:h-[280px]"
              />
            </section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function InquireBookingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <InquireBookingContent />
    </Suspense>
  );
}
