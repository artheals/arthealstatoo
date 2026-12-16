"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  CalendarOff,
  Sparkles,
  Flag,
  Clock,
  Building2,
  User,
  AlertCircle,
  AlertTriangle,
  Check,
} from "lucide-react";
import type {
  Booking,
  CalendarBlock,
  CalendarBlockScope,
  CalendarBlockType,
} from "@/types/supabase";
import {
  getStudioDateString,
  normalizeArtistKey,
  shiftDateString,
} from "@/lib/slots";
import { formatBsFull } from "@/lib/nepali-date";

interface CalendarBlockModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (blocks: CalendarBlock[]) => void;
  initialDate?: string;
  initialArtistName?: string;
  artists: { id: string; name: string }[];
  existingBookings?: Booking[];
  isArtist: boolean;
  currentUser?: {
    name: string;
    email: string;
    role: "admin" | "artist" | "manager";
  } | null;
}

const BLOCK_TYPE_OPTIONS: {
  id: CalendarBlockType;
  label: string;
  desc: string;
  defaultTitle: string;
  icon: typeof CalendarOff;
  tone: string;
}[] = [
  {
    id: "off",
    label: "Day Off",
    desc: "Weekly off or personal leave",
    defaultTitle: "Day Off",
    icon: CalendarOff,
    tone: "border-slate-400/50 bg-slate-500/20 text-slate-100",
  },
  {
    id: "holiday",
    label: "Festival / Holiday",
    desc: "Tihar, Dashain, or closed day",
    defaultTitle: "Studio Holiday",
    icon: Sparkles,
    tone: "border-rose-400/50 bg-rose-500/20 text-rose-100",
  },
  {
    id: "convention",
    label: "Convention",
    desc: "Tattoo expo or guest spot",
    defaultTitle: "Tattoo Convention",
    icon: Flag,
    tone: "border-purple-400/50 bg-purple-500/20 text-purple-100",
  },
  {
    id: "partial",
    label: "Partial / Note",
    desc: "e.g. Leave at 5 PM",
    defaultTitle: "Leave at 5 PM",
    icon: Clock,
    tone: "border-amber-400/50 bg-amber-500/20 text-amber-100",
  },
];

function countRangeDays(start: string, end: string): number {
  if (!start || !end || end <= start) return 1;
  let count = 1;
  let cursor = start;
  while (cursor < end && count < 14) {
    cursor = shiftDateString(cursor, 1);
    count += 1;
  }
  return count;
}

export default function CalendarBlockModal({
  isOpen,
  onClose,
  onSuccess,
  initialDate,
  initialArtistName,
  artists,
  existingBookings = [],
  isArtist,
  currentUser,
}: CalendarBlockModalProps) {
  const [scope, setScope] = useState<CalendarBlockScope>("artist");
  const [blockType, setBlockType] = useState<CalendarBlockType>("off");
  const [selectedArtistId, setSelectedArtistId] = useState<string>("");
  const [selectedArtistName, setSelectedArtistName] = useState<string>("");
  const [startDate, setStartDate] = useState<string>(() => getStudioDateString(0));
  const [endDate, setEndDate] = useState<string>("");
  const [title, setTitle] = useState<string>("Day Off");
  const [notes, setNotes] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const baseDate = initialDate || getStudioDateString(0);
    setStartDate(baseDate);
    setEndDate("");
    setBlockType("off");
    setTitle("Day Off");
    setNotes("");
    setError(null);

    if (isArtist) {
      setScope("artist");
      const matched = artists.find(
        (a) =>
          a.name.trim().toLowerCase() === (currentUser?.name || "").trim().toLowerCase()
      );
      setSelectedArtistId(matched?.id || "");
      setSelectedArtistName(matched?.name || currentUser?.name || "");
    } else if (initialArtistName && initialArtistName !== "all") {
      setScope("artist");
      const matched = artists.find(
        (a) => a.name.trim().toLowerCase() === initialArtistName.trim().toLowerCase()
      );
      setSelectedArtistId(matched?.id || "");
      setSelectedArtistName(matched?.name || initialArtistName);
    } else {
      setScope(artists.length > 0 ? "artist" : "studio");
      setSelectedArtistId(artists[0]?.id || "");
      setSelectedArtistName(artists[0]?.name || "");
    }
  }, [isOpen, initialDate, initialArtistName, artists, isArtist, currentUser?.name]);

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, saving]);

  const handleBlockTypeSelect = (nextType: CalendarBlockType) => {
    setBlockType(nextType);
    const meta = BLOCK_TYPE_OPTIONS.find((o) => o.id === nextType);
    const isDefault = BLOCK_TYPE_OPTIONS.some(
      (o) => o.defaultTitle.toLowerCase() === title.trim().toLowerCase()
    );
    if (meta && (!title.trim() || isDefault)) {
      setTitle(meta.defaultTitle);
    }
    if (!isArtist && nextType === "holiday") {
      setScope("studio");
    }
  };

  const rangeDays = countRangeDays(startDate, endDate);

  // Detect any active client bookings overlapping the requested off-day / holiday range
  const conflictingBookings = useMemo(() => {
    if (!startDate || existingBookings.length === 0) return [];
    const targetDates = new Set<string>();
    let cursor = startDate;
    for (let i = 0; i < rangeDays; i++) {
      targetDates.add(cursor);
      cursor = shiftDateString(cursor, 1);
    }

    const artistKey = normalizeArtistKey(selectedArtistName || currentUser?.name);
    return existingBookings.filter((b) => {
      if (b.isArchived === true) return false;
      if (b.status === "cancelled" || b.status === "completed") return false;
      if (!b.requestedDate || !targetDates.has(b.requestedDate)) return false;
      if (scope === "studio") return true;
      return Boolean(artistKey && normalizeArtistKey(b.preferredArtist) === artistKey);
    });
  }, [startDate, rangeDays, existingBookings, scope, selectedArtistName, currentUser?.name]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!startDate) {
      setError("Please select a date.");
      return;
    }
    if (scope === "artist" && !selectedArtistName.trim()) {
      setError("Please choose a resident artist.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/calendar-blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          startDate,
          endDate: endDate && endDate > startDate ? endDate : undefined,
          scope,
          artistId: scope === "artist" ? selectedArtistId || undefined : undefined,
          artistName: scope === "artist" ? selectedArtistName : undefined,
          blockType,
          title: title.trim() || "Day Off",
          notes: notes.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || "Failed to save calendar block.");
        return;
      }
      onSuccess(data.blocks || []);
      onClose();
    } catch {
      setError("Network error while saving calendar block.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[105] flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-md"
          onClick={() => !saving && onClose()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-block-modal-title"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[92vh] bg-zinc-950 border border-white/15 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-300">
                  <CalendarOff size={18} />
                </div>
                <div>
                  <h2
                    id="calendar-block-modal-title"
                    className="font-serif text-xl text-white font-light"
                  >
                    {isArtist ? "Apply for Off-Day / Holiday" : "Mark Off Day or Holiday"}
                  </h2>
                  <p className="text-[11px] font-sans text-white/45">
                    {isArtist
                      ? "Request personal leave, festival days, or conventions (sent to Admin for approval)"
                      : "Block artist off-days, conventions, or studio festivals like Tihar"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={onClose}
                disabled={saving}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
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

              {/* Scope Switcher (Admin/Manager only) */}
              {!isArtist && (
                <div className="space-y-2">
                  <label className="text-[11px] font-mono uppercase tracking-widest text-white/50 block">
                    Applies To
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setScope("artist")}
                      className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        scope === "artist"
                          ? "bg-white text-black border-white"
                          : "bg-white/5 text-white/65 border-white/10 hover:text-white"
                      }`}
                    >
                      <User size={14} />
                      <span>Specific Artist</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScope("studio")}
                      className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        scope === "studio"
                          ? "bg-rose-500 text-white border-rose-400"
                          : "bg-white/5 text-white/65 border-white/10 hover:text-white"
                      }`}
                    >
                      <Building2 size={14} />
                      <span>Whole Studio</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Artist Picker */}
              {scope === "artist" && !isArtist && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="block-artist-select"
                    className="text-[11px] font-mono uppercase tracking-widest text-white/50 block"
                  >
                    Resident Artist
                  </label>
                  <select
                    id="block-artist-select"
                    value={selectedArtistId || selectedArtistName}
                    onChange={(e) => {
                      const val = e.target.value;
                      const match = artists.find((a) => a.id === val || a.name === val);
                      setSelectedArtistId(match?.id || "");
                      setSelectedArtistName(match?.name || val);
                    }}
                    className="w-full min-h-[44px] bg-black/70 border border-white/15 focus:border-white/40 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none cursor-pointer"
                  >
                    {artists.map((a) => (
                      <option key={a.id} value={a.id} className="bg-zinc-950">
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Block Type Grid */}
              <div className="space-y-2">
                <label className="text-[11px] font-mono uppercase tracking-widest text-white/50 block">
                  Block Type
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {BLOCK_TYPE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = blockType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleBlockTypeSelect(opt.id)}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col gap-1 ${
                          active
                            ? opt.tone
                            : "border-white/10 bg-white/[0.02] text-white/65 hover:border-white/25 hover:text-white"
                        }`}
                      >
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <Icon size={14} />
                          <span>{opt.label}</span>
                        </div>
                        <span className="text-[10px] opacity-75">{opt.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Date Range */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="block-start-date"
                    className="text-[11px] font-mono uppercase tracking-widest text-white/50 block"
                  >
                    Start Date *
                  </label>
                  <input
                    id="block-start-date"
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (endDate && e.target.value > endDate) setEndDate("");
                    }}
                    className="w-full min-h-[44px] bg-black/70 border border-white/15 focus:border-white/40 rounded-xl px-3.5 py-2 text-xs font-mono text-white outline-none [color-scheme:dark]"
                  />
                  {startDate && (
                    <span className="text-[10px] font-mono text-white/45 block">
                      {formatBsFull(startDate)}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="block-end-date"
                    className="text-[11px] font-mono uppercase tracking-widest text-white/50 block"
                  >
                    End Date (Optional Range)
                  </label>
                  <input
                    id="block-end-date"
                    type="date"
                    min={startDate}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full min-h-[44px] bg-black/70 border border-white/15 focus:border-white/40 rounded-xl px-3.5 py-2 text-xs font-mono text-white outline-none [color-scheme:dark]"
                  />
                  {endDate && endDate > startDate ? (
                    <span className="text-[10px] font-mono text-emerald-300 block">
                      {rangeDays} days ({formatBsFull(endDate)})
                    </span>
                  ) : (
                    <span className="text-[10px] text-white/35 block">
                      Leave empty for a single day (max 14 days)
                    </span>
                  )}
                </div>
              </div>

              {/* Label & Notes */}
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="block-title-input"
                    className="text-[11px] font-mono uppercase tracking-widest text-white/50 block"
                  >
                    Calendar Label
                  </label>
                  <input
                    id="block-title-input"
                    type="text"
                    required
                    placeholder="e.g. Tihar, Monday Off, Nepal Tattoo Convention, Leave at 5 PM"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full min-h-[44px] bg-black/70 border border-white/15 focus:border-white/40 rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-white/25 outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="block-notes-input"
                    className="text-[11px] font-mono uppercase tracking-widest text-white/50 block"
                  >
                    Notes (Optional)
                  </label>
                  <input
                    id="block-notes-input"
                    type="text"
                    placeholder="e.g. No appointments after 5 PM, or studio reopens Sunday"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full min-h-[44px] bg-black/70 border border-white/15 focus:border-white/40 rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-white/25 outline-none"
                  />
                </div>
              </div>

              {conflictingBookings.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-100 flex items-start gap-2.5 leading-relaxed">
                  <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold text-amber-300">
                      {conflictingBookings.length} active client session
                      {conflictingBookings.length === 1 ? "" : "s"} on{" "}
                      {rangeDays > 1 ? "these dates" : "this date"}:
                    </div>
                    <div className="flex flex-col gap-0.5 text-[11px] text-amber-100/85">
                      {conflictingBookings.slice(0, 4).map((b) => (
                        <span key={b._id}>
                          • {b.requestedDate}: <strong>{b.clientName}</strong> (
                          {b.status || "pending"}
                          {b.preferredArtist ? ` · ${b.preferredArtist}` : ""})
                        </span>
                      ))}
                      {conflictingBookings.length > 4 && (
                        <span className="text-amber-200/70">
                          +{conflictingBookings.length - 4} more session(s)
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-amber-200/75 pt-0.5">
                      {isArtist
                        ? "You can still submit — Studio Admin will review and help coordinate rescheduling if needed."
                        : "Consider rescheduling these clients before finalizing the closure."}
                    </p>
                  </div>
                </div>
              )}

              {isArtist && (
                <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/15 text-xs text-white/75 flex items-start gap-2.5 leading-relaxed">
                  <Clock size={14} className="text-[#C5A059] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">Approval Workflow:</strong> Your request will
                    show as <strong className="text-amber-300">Pending Approval</strong> until
                    Studio Admin approves it. Once approved, online bookings for you on{" "}
                    {rangeDays > 1 ? `these ${rangeDays} dates` : "this date"} pause automatically.
                  </span>
                </div>
              )}

              {scope === "studio" && (blockType === "off" || blockType === "holiday") && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200 leading-relaxed">
                  <strong>Heads up:</strong> Marking a whole-studio holiday or closure will also pause online client booking requests on{" "}
                  {rangeDays > 1 ? `these ${rangeDays} dates` : "this date"}.
                </div>
              )}

              {/* Actions */}
              <div className="pt-4 border-t border-white/10 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-white/15 text-xs uppercase tracking-wider text-white/70 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  data-testid="submit-calendar-block"
                  className="min-h-[44px] px-6 py-2.5 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Check size={14} />
                  <span>
                    {saving
                      ? isArtist
                        ? "Submitting..."
                        : "Saving..."
                      : isArtist
                      ? rangeDays > 1
                        ? `Submit ${rangeDays}-Day Request`
                        : "Submit Leave Request"
                      : rangeDays > 1
                      ? `Save ${rangeDays} Days`
                      : "Save to Calendar"}
                  </span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
