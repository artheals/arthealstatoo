"use client";

import { useState, useMemo, useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  CalendarOff,
  CalendarDays,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Edit3,
  Trash2,
  CopyPlus,
  User,
  Sparkles,
  Flag,
  Building2,
  PauseCircle,
  Footprints,
  Banknote,
} from "lucide-react";
import type { Artist, Booking, CalendarBlock } from "@/types/supabase";
import { formatNpr } from "@/lib/finance";
import {
  formatDateLabel,
  formatTimeSlotDisplay,
  getDayOfWeekForDate,
  getStudioDateString,
  isUnassignedTimeSlot,
  normalizeArtistKey,
  parseSlotRangeMinutes,
  shiftDateString,
} from "@/lib/slots";
import {
  formatBsCompact,
  formatBsFull,
  formatBsMonthSpan,
  formatBsShort,
} from "@/lib/nepali-date";

interface StudioBookingCalendarProps {
  bookings: Booking[];
  artists: Artist[];
  calendarBlocks: CalendarBlock[];
  closedDays: string[];
  blockedDates: string[];
  isAdmin: boolean;
  isArtist: boolean;
  currentArtistName?: string;
  initialArtistFilter?: string;
  onSelectDaySchedule: (date: string) => void;
  onOpenManualBooking: (prefill?: {
    date?: string;
    artist?: string;
    clientName?: string;
    clientPhone?: string;
    clientEmail?: string;
    placement?: string;
    size?: string;
    concept?: string;
    status?: "confirmed" | "hold" | "completed";
  }) => void;
  onOpenBlockModal: (prefill?: { date?: string; artistName?: string }) => void;
  onDeleteBlock: (blockId: string) => Promise<void>;
  onDeleteBlocks?: (blockIds: string[]) => Promise<void>;
  onReviewBlock?: (
    blockIds: string[],
    decision: "approved" | "declined",
    reviewNote?: string
  ) => Promise<void>;
  onRequestConfirm: (booking: Booking) => void;
  onCompleteSession: (booking: Booking) => void;
  onEditBooking: (booking: Booking) => void;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getMonthCells(year: number, month1To12: number) {
  const firstDayOfWeek = new Date(Date.UTC(year, month1To12 - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
  const totalSlots = Math.ceil((firstDayOfWeek + daysInMonth) / 7) * 7;

  const cells: {
    dateStr: string;
    dayNum: number;
    inCurrentMonth: boolean;
  }[] = [];

  for (let i = 0; i < totalSlots; i++) {
    const offset = i - firstDayOfWeek;
    const utc = new Date(Date.UTC(year, month1To12 - 1, 1 + offset));
    const y = utc.getUTCFullYear();
    const m = utc.getUTCMonth() + 1;
    const d = utc.getUTCDate();
    cells.push({
      dateStr: `${y}-${pad2(m)}-${pad2(d)}`,
      dayNum: d,
      inCurrentMonth: y === year && m === month1To12,
    });
  }
  return cells;
}

function formatShortChipTime(slot?: string): string {
  if (!slot) return "";
  if (isUnassignedTimeSlot(slot)) return "Flex";
  if (slot.toLowerCase().includes("walk-in")) return "Walk-in";
  const parsed = parseSlotRangeMinutes(slot);
  if (parsed) {
    const h = Math.floor(parsed.startMinutes / 60);
    const m = parsed.startMinutes % 60;
    const suffix = h >= 12 ? "p" : "a";
    const h12 = h % 12 || 12;
    return m === 0 ? `${h12}${suffix}` : `${h12}:${pad2(m)}${suffix}`;
  }
  return slot.slice(0, 8);
}

function sortDayBookings(list: Booking[]): Booking[] {
  return [...list].sort((a, b) => {
    const aParsed = parseSlotRangeMinutes(a.requestedTimeSlot || "");
    const bParsed = parseSlotRangeMinutes(b.requestedTimeSlot || "");
    if (aParsed && bParsed) return aParsed.startMinutes - bParsed.startMinutes;
    if (aParsed) return -1;
    if (bParsed) return 1;
    return (a.submittedAt || "").localeCompare(b.submittedAt || "");
  });
}

interface LeaveRequestGroup {
  key: string;
  ids: string[];
  artistName: string;
  blockType: CalendarBlock["blockType"];
  title: string;
  notes: string;
  approvalStatus: CalendarBlock["approvalStatus"];
  reviewNote: string;
  startDate: string;
  endDate: string;
  dates: string[];
}

function groupLeaveRequests(blocks: CalendarBlock[]): LeaveRequestGroup[] {
  const sorted = [...blocks].sort((a, b) => {
    const artistCmp = (a.artistName || "").localeCompare(b.artistName || "");
    if (artistCmp !== 0) return artistCmp;
    const statusCmp = (a.approvalStatus || "approved").localeCompare(
      b.approvalStatus || "approved"
    );
    if (statusCmp !== 0) return statusCmp;
    const titleCmp = a.title.localeCompare(b.title);
    if (titleCmp !== 0) return titleCmp;
    return a.blockDate.localeCompare(b.blockDate);
  });

  const groups: LeaveRequestGroup[] = [];
  for (const blk of sorted) {
    const status = blk.approvalStatus || "approved";
    const last = groups[groups.length - 1];
    const isConsecutive =
      last &&
      normalizeArtistKey(last.artistName) === normalizeArtistKey(blk.artistName) &&
      last.blockType === blk.blockType &&
      last.title === blk.title &&
      last.approvalStatus === status &&
      (blk.blockDate === last.endDate || blk.blockDate === shiftDateString(last.endDate, 1));

    if (isConsecutive) {
      last.ids.push(blk.id);
      if (!last.dates.includes(blk.blockDate)) {
        last.dates.push(blk.blockDate);
      }
      last.endDate = blk.blockDate;
      if (!last.notes && blk.notes) last.notes = blk.notes;
      if (!last.reviewNote && blk.reviewNote) last.reviewNote = blk.reviewNote;
    } else {
      groups.push({
        key: blk.id,
        ids: [blk.id],
        artistName: blk.artistName || "Resident Artist",
        blockType: blk.blockType,
        title: blk.title,
        notes: blk.notes || "",
        approvalStatus: status,
        reviewNote: blk.reviewNote || "",
        startDate: blk.blockDate,
        endDate: blk.blockDate,
        dates: [blk.blockDate],
      });
    }
  }

  return groups.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

function getBlockChipStyle(block: CalendarBlock): string {
  if (block.approvalStatus === "pending") {
    return "bg-amber-500/15 border-amber-400/50 border-dashed text-amber-200";
  }
  if (block.scope === "studio" || block.blockType === "holiday") {
    return "bg-rose-500/15 border-rose-500/35 text-rose-200";
  }
  if (block.blockType === "convention") {
    return "bg-purple-500/15 border-purple-500/35 text-purple-200";
  }
  if (block.blockType === "partial") {
    return "bg-amber-500/15 border-amber-500/35 text-amber-200";
  }
  return "bg-zinc-800/90 border-white/15 text-zinc-300";
}

function getBookingChipStyle(status: Booking["status"]): string {
  if (status === "confirmed") {
    return "bg-emerald-500/15 border-emerald-500/35 text-emerald-200";
  }
  if (status === "hold") {
    return "bg-[#C5A059]/20 border-[#C5A059]/45 text-[#F3DA9A]";
  }
  if (status === "pending" || !status) {
    return "bg-sky-500/15 border-sky-400/35 text-sky-200";
  }
  if (status === "completed") {
    return "bg-white/[0.06] border-white/15 text-white/60";
  }
  return "bg-rose-500/10 border-rose-500/20 text-rose-300/60 line-through";
}

export default function StudioBookingCalendar({
  bookings,
  artists,
  calendarBlocks,
  closedDays,
  blockedDates,
  isAdmin,
  isArtist,
  currentArtistName,
  initialArtistFilter,
  onSelectDaySchedule,
  onOpenManualBooking,
  onOpenBlockModal,
  onDeleteBlock,
  onDeleteBlocks,
  onReviewBlock,
  onRequestConfirm,
  onCompleteSession,
  onEditBooking,
}: StudioBookingCalendarProps) {
  const todayStr = getStudioDateString(0);
  const [initY, initM] = todayStr.split("-").map(Number);

  const [viewYear, setViewYear] = useState<number>(initY);
  const [viewMonth, setViewMonth] = useState<number>(initM);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [artistFilter, setArtistFilter] = useState<string>(initialArtistFilter || "all");
  const [deletingBlockId, setDeletingBlockId] = useState<string | null>(null);
  const [reviewingKey, setReviewingKey] = useState<string | null>(null);
  const [decliningKey, setDecliningKey] = useState<string | null>(null);
  const [declineNoteInput, setDeclineNoteInput] = useState<string>("");

  useEffect(() => {
    if (!isArtist && initialArtistFilter) {
      setArtistFilter(initialArtistFilter);
    }
  }, [initialArtistFilter, isArtist]);

  const monthPrefix = `${viewYear}-${pad2(viewMonth)}`;
  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(viewYear, viewMonth - 1, 15)));
  const bsMonthSpan = formatBsMonthSpan(viewYear, viewMonth);

  const cells = useMemo(
    () => getMonthCells(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  // Filter non-archived, non-cancelled bookings by selected artist pill
  const activeCalendarBookings = useMemo(() => {
    const live = bookings.filter(
      (b) => b.isArchived !== true && b.status !== "cancelled"
    );
    if (isArtist || artistFilter === "all") return live;
    const targetKey = normalizeArtistKey(artistFilter);
    return live.filter((b) => normalizeArtistKey(b.preferredArtist) === targetKey);
  }, [bookings, artistFilter, isArtist]);

  // Visible calendar blocks exclude declined requests so the month grid stays clean
  const scopedBlocks = useMemo(() => {
    const visible = calendarBlocks.filter((blk) => blk.approvalStatus !== "declined");
    if (isArtist || artistFilter === "all") return visible;
    const targetKey = normalizeArtistKey(artistFilter);
    return visible.filter(
      (blk) =>
        blk.scope === "studio" ||
        normalizeArtistKey(blk.artistName) === targetKey
    );
  }, [calendarBlocks, artistFilter, isArtist]);

  // Admin/Manager pending leave queue (grouped multi-day requests)
  const pendingLeaveGroups = useMemo(() => {
    if (isArtist) return [];
    const pendingArtistBlocks = calendarBlocks.filter(
      (blk) => blk.scope === "artist" && blk.approvalStatus === "pending"
    );
    return groupLeaveRequests(pendingArtistBlocks);
  }, [calendarBlocks, isArtist]);

  // Artist personal leave request tracker (upcoming or recently pending/declined)
  const myLeaveGroups = useMemo(() => {
    if (!isArtist) return [];
    const myBlocks = calendarBlocks.filter(
      (blk) =>
        blk.scope === "artist" &&
        (blk.blockDate >= todayStr || blk.approvalStatus === "pending")
    );
    return groupLeaveRequests(myBlocks);
  }, [calendarBlocks, isArtist, todayStr]);

  const countConflictsForGroup = (group: LeaveRequestGroup) => {
    const dateSet = new Set(group.dates);
    const artistKey = normalizeArtistKey(group.artistName);
    return bookings.filter(
      (b) =>
        b.isArchived !== true &&
        b.status !== "cancelled" &&
        b.status !== "completed" &&
        dateSet.has(b.requestedDate || "") &&
        normalizeArtistKey(b.preferredArtist) === artistKey
    );
  };

  const handleReviewGroup = async (
    group: LeaveRequestGroup,
    decision: "approved" | "declined",
    note = ""
  ) => {
    if (!onReviewBlock) return;
    setReviewingKey(group.key);
    try {
      await onReviewBlock(group.ids, decision, note);
      if (decliningKey === group.key) {
        setDecliningKey(null);
        setDeclineNoteInput("");
      }
    } finally {
      setReviewingKey(null);
    }
  };

  const handleWithdrawGroup = async (group: LeaveRequestGroup) => {
    setDeletingBlockId(group.key);
    try {
      if (onDeleteBlocks) {
        await onDeleteBlocks(group.ids);
      } else {
        for (const id of group.ids) {
          await onDeleteBlock(id);
        }
      }
    } finally {
      setDeletingBlockId(null);
    }
  };

  const bookingsByDate = useMemo(() => {
    const map = new Map<string, Booking[]>();
    for (const b of activeCalendarBookings) {
      if (!b.requestedDate) continue;
      const arr = map.get(b.requestedDate) || [];
      arr.push(b);
      map.set(b.requestedDate, arr);
    }
    for (const [key, list] of map.entries()) {
      map.set(key, sortDayBookings(list));
    }
    return map;
  }, [activeCalendarBookings]);

  const blocksByDate = useMemo(() => {
    const map = new Map<string, CalendarBlock[]>();
    for (const blk of scopedBlocks) {
      const arr = map.get(blk.blockDate) || [];
      arr.push(blk);
      map.set(blk.blockDate, arr);
    }
    return map;
  }, [scopedBlocks]);

  // Month KPI counts
  const monthStats = useMemo(() => {
    let confirmed = 0;
    let holds = 0;
    let pending = 0;
    let completed = 0;
    for (const b of activeCalendarBookings) {
      if (!b.requestedDate?.startsWith(monthPrefix)) continue;
      if (b.status === "confirmed") confirmed += 1;
      else if (b.status === "hold") holds += 1;
      else if (b.status === "completed") completed += 1;
      else pending += 1;
    }
    const offBlocks = scopedBlocks.filter((blk) =>
      blk.blockDate.startsWith(monthPrefix)
    ).length;
    return { confirmed, holds, pending, completed, offBlocks };
  }, [activeCalendarBookings, scopedBlocks, monthPrefix]);

  const stepMonth = (delta: number) => {
    const next = new Date(Date.UTC(viewYear, viewMonth - 1 + delta, 1));
    const ny = next.getUTCFullYear();
    const nm = next.getUTCMonth() + 1;
    setViewYear(ny);
    setViewMonth(nm);
    if (!selectedDate.startsWith(`${ny}-${pad2(nm)}`)) {
      setSelectedDate(`${ny}-${pad2(nm)}-01`);
    }
  };

  const jumpToToday = () => {
    const [ty, tm] = todayStr.split("-").map(Number);
    setViewYear(ty);
    setViewMonth(tm);
    setSelectedDate(todayStr);
  };

  const selectedDayBookings = bookingsByDate.get(selectedDate) || [];
  const selectedDayBlocks = blocksByDate.get(selectedDate) || [];
  const selectedDayOfWeek = getDayOfWeekForDate(selectedDate);
  const isRegularClosedDay = closedDays.includes(selectedDayOfWeek);
  const isSettingsBlockedDay = blockedDates.includes(selectedDate);

  const handleDeleteBlockClick = async (id: string) => {
    setDeletingBlockId(id);
    try {
      await onDeleteBlock(id);
    } finally {
      setDeletingBlockId(null);
    }
  };

  const canDeleteBlock = (block: CalendarBlock) => {
    if (isAdmin || !isArtist) return true;
    return (
      block.scope === "artist" &&
      normalizeArtistKey(block.artistName) === normalizeArtistKey(currentArtistName)
    );
  };

  const activeArtistPrefill =
    !isArtist && artistFilter !== "all" ? artistFilter : undefined;

  return (
    <div className="flex flex-col gap-6" data-testid="studio-month-calendar">
      {/* Top Bar: Month Stepper + Artist Calendar Switcher + Mark Off CTA */}
      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Month Stepper + Dual AD/BS Title */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => stepMonth(-1)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={jumpToToday}
                className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-sans uppercase tracking-wider font-semibold text-white/80 hover:text-white transition-colors cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => stepMonth(1)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="flex flex-col">
              <h2 className="font-serif text-2xl sm:text-3xl text-white leading-tight">
                {monthLabel}
              </h2>
              {bsMonthSpan && (
                <span className="font-mono text-[11px] text-[#C5A059] tracking-wider uppercase">
                  {bsMonthSpan}
                </span>
              )}
            </div>
          </div>

          {/* Right Quick Actions & Month Summary Pills */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono bg-black/50 border border-white/10 rounded-xl px-3.5 py-2">
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                {monthStats.confirmed} Confirmed
              </span>
              <span className="text-white/20">•</span>
              <span className="inline-flex items-center gap-1.5 text-[#F3DA9A]">
                <span className="w-2 h-2 rounded-full bg-[#C5A059]" />
                {monthStats.holds} Hold{monthStats.holds === 1 ? "" : "s"}
              </span>
              <span className="text-white/20">•</span>
              <span className="inline-flex items-center gap-1.5 text-sky-300">
                <span className="w-2 h-2 rounded-full bg-sky-400" />
                {monthStats.pending} Pending
              </span>
              {monthStats.offBlocks > 0 && (
                <>
                  <span className="text-white/20">•</span>
                  <span className="inline-flex items-center gap-1.5 text-rose-300">
                    <span className="w-2 h-2 rounded-full bg-rose-400" />
                    {monthStats.offBlocks} Off/Holiday
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              data-testid="open-calendar-block-modal"
              onClick={() =>
                onOpenBlockModal({
                  date: selectedDate,
                  artistName: activeArtistPrefill,
                })
              }
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-sans uppercase tracking-wider font-semibold text-white flex items-center gap-2 transition-colors cursor-pointer"
            >
              <CalendarOff size={14} className="text-rose-300" />
              <span>{isArtist ? "Apply Off / Holiday" : "Mark Off / Holiday"}</span>
            </button>
          </div>
        </div>

        {/* Artist Calendar Filter Rail (Admin & Manager only) */}
        {!isArtist && artists.length > 0 && (
          <div className="flex items-center gap-2 pt-3 border-t border-white/10 overflow-x-auto no-scrollbar">
            <span className="text-[10px] font-mono uppercase tracking-widest text-white/40 shrink-0 mr-1 flex items-center gap-1.5">
              <User size={12} /> Calendar:
            </span>
            <button
              type="button"
              onClick={() => setArtistFilter("all")}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-sans font-medium whitespace-nowrap transition-colors cursor-pointer border ${
                artistFilter === "all"
                  ? "bg-white text-black border-white font-semibold"
                  : "bg-white/5 text-white/65 border-white/10 hover:text-white"
              }`}
            >
              All Studio
            </button>
            {artists.map((artist) => {
              const active = artistFilter === artist.name;
              return (
                <button
                  key={artist._id}
                  type="button"
                  onClick={() => setArtistFilter(artist.name)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-sans font-medium whitespace-nowrap transition-colors cursor-pointer border ${
                    active
                      ? "bg-[#C5A059] text-black border-[#C5A059] font-semibold"
                      : "bg-white/5 text-white/65 border-white/10 hover:text-white"
                  }`}
                >
                  {artist.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ADMIN / MANAGER: Pending Artist Leave & Holiday Approval Queue */}
      {!isArtist && pendingLeaveGroups.length > 0 && onReviewBlock && (
        <div
          data-testid="pending-leave-approvals"
          className="bg-amber-500/[0.07] border border-amber-500/35 rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-amber-500/20">
            <div className="flex items-center gap-2 text-amber-300 font-mono text-xs uppercase tracking-wider font-bold">
              <Clock size={14} />
              <span>
                Artist Leave &amp; Holiday Requests ({pendingLeaveGroups.length} Pending)
              </span>
            </div>
            <span className="text-[11px] text-amber-200/70 font-sans">
              Approving blocks online booking for that artist on those dates automatically.
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {pendingLeaveGroups.map((group) => {
              const conflicts = countConflictsForGroup(group);
              const isBusy = reviewingKey === group.key;
              const isDeclining = decliningKey === group.key;
              const dateRangeText =
                group.dates.length > 1
                  ? `${group.startDate} → ${group.endDate} (${group.dates.length} days)`
                  : `${group.startDate} (${formatBsShort(group.startDate)})`;

              return (
                <div
                  key={group.key}
                  className="bg-black/70 border border-white/10 rounded-xl p-4 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-serif text-lg text-white">
                          {group.artistName}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-amber-500/20 text-amber-300 border border-amber-400/35">
                          {group.title}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-white/60">
                        {dateRangeText}
                      </div>
                      {group.notes && (
                        <p className="text-xs text-white/60 pt-0.5">{group.notes}</p>
                      )}
                    </div>
                  </div>

                  {conflicts.length > 0 && (
                    <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/35 text-[11px] text-rose-200 flex items-center gap-2">
                      <AlertTriangle size={13} className="text-rose-400 shrink-0" />
                      <span>
                        <strong>{conflicts.length} active session{conflicts.length === 1 ? "" : "s"}</strong>{" "}
                        already booked ({conflicts.slice(0, 2).map((c) => c.clientName).join(", ")}
                        {conflicts.length > 2 ? ` +${conflicts.length - 2}` : ""})
                      </span>
                    </div>
                  )}

                  {isDeclining ? (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Optional reason (e.g. Saturday fully booked)"
                        value={declineNoteInput}
                        onChange={(e) => setDeclineNoteInput(e.target.value)}
                        className="flex-1 min-h-[38px] bg-zinc-950 border border-white/15 focus:border-rose-400 rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-white/30 outline-none"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleReviewGroup(group, "declined", declineNoteInput)
                          }
                          className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                        >
                          Confirm Decline
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setDecliningKey(null);
                            setDeclineNoteInput("");
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 text-[11px] uppercase tracking-wider cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleReviewGroup(group, "approved")}
                        className="min-h-[38px] px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 size={13} />
                        <span>Approve Leave</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setDecliningKey(group.key);
                          setDeclineNoteInput("");
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <XCircle size={13} />
                        <span>Decline</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDate(group.startDate);
                          const [gy, gm] = group.startDate.split("-").map(Number);
                          if (gy && gm) {
                            setViewYear(gy);
                            setViewMonth(gm);
                          }
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg text-white/60 hover:text-white text-[11px] uppercase tracking-wider cursor-pointer ml-auto"
                      >
                        Jump to Date
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ARTIST VIEW: My Leave & Off-Day Request Status Strip */}
      {isArtist && myLeaveGroups.length > 0 && (
        <div
          data-testid="artist-leave-requests"
          className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-widest text-white/60 flex items-center gap-2">
              <CalendarOff size={13} className="text-[#C5A059]" />
              <span>My Off-Days &amp; Leave Requests ({myLeaveGroups.length})</span>
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {myLeaveGroups.map((group) => {
              const isPending = group.approvalStatus === "pending";
              const isDeclined = group.approvalStatus === "declined";
              const dateRangeText =
                group.dates.length > 1
                  ? `${group.startDate} → ${group.endDate} (${group.dates.length}d)`
                  : `${group.startDate} · ${formatBsShort(group.startDate)}`;
              return (
                <div
                  key={group.key}
                  className={`p-3 rounded-xl border flex flex-col gap-1.5 text-xs ${
                    isPending
                      ? "bg-amber-500/10 border-amber-400/35"
                      : isDeclined
                      ? "bg-rose-500/10 border-rose-500/30"
                      : "bg-emerald-500/10 border-emerald-500/30"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{group.title}</div>
                      <div className="text-[10px] font-mono text-white/60">
                        {dateRangeText}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase tracking-wider shrink-0 inline-flex items-center gap-1 ${
                        isPending
                          ? "bg-amber-500/20 text-amber-200 border border-amber-400/40"
                          : isDeclined
                          ? "bg-rose-500/20 text-rose-200 border border-rose-400/40"
                          : "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40"
                      }`}
                    >
                      {isPending ? (
                        <>
                          <Clock size={10} /> Pending
                        </>
                      ) : isDeclined ? (
                        <>
                          <XCircle size={10} /> Declined
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={10} /> Approved
                        </>
                      )}
                    </span>
                  </div>
                  {group.reviewNote && (
                    <p className="text-[11px] text-white/75 italic">
                      Admin note: &ldquo;{group.reviewNote}&rdquo;
                    </p>
                  )}
                  <div className="flex items-center justify-end pt-1">
                    <button
                      type="button"
                      disabled={deletingBlockId === group.key}
                      onClick={() => void handleWithdrawGroup(group)}
                      className="text-[10px] font-mono uppercase tracking-wider text-white/55 hover:text-rose-300 transition-colors cursor-pointer disabled:opacity-40"
                    >
                      {isPending ? "Withdraw Request" : isDeclined ? "Dismiss" : "Cancel Leave"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Split: Month Grid (Left) + Selected Day Agenda Inspector (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT: Full Month Grid */}
        <div className="xl:col-span-8 bg-zinc-950/90 border border-white/10 rounded-3xl overflow-hidden shadow-2xl">
          {/* Weekday Header Row */}
          <div className="grid grid-cols-7 border-b border-white/10 bg-white/[0.02]">
            {WEEKDAYS.map((day) => {
              const isStudioOffWeekday = closedDays.some((cd) =>
                cd.toLowerCase().startsWith(day.toLowerCase())
              );
              return (
                <div
                  key={day}
                  className="py-3 px-2 text-center text-[10px] font-mono uppercase tracking-widest text-white/50 flex items-center justify-center gap-1"
                >
                  <span>{day}</span>
                  {isStudioOffWeekday && (
                    <span className="hidden sm:inline text-[9px] text-rose-400/80">
                      (Off)
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Month Day Cells */}
          <div className="grid grid-cols-7 divide-x divide-y divide-white/[0.07]">
            {cells.map((cell) => {
              const dayBookings = bookingsByDate.get(cell.dateStr) || [];
              const dayBlocks = blocksByDate.get(cell.dateStr) || [];
              const isToday = cell.dateStr === todayStr;
              const isSelected = cell.dateStr === selectedDate;
              const hasStudioClosure =
                blockedDates.includes(cell.dateStr) ||
                dayBlocks.some(
                  (blk) =>
                    blk.scope === "studio" &&
                    (blk.blockType === "holiday" || blk.blockType === "off")
                );

              const bsShort = formatBsShort(cell.dateStr);
              const bsCompact = formatBsCompact(cell.dateStr);

              const visibleBookings = dayBookings.slice(0, 3);
              const overflowCount = Math.max(0, dayBookings.length - visibleBookings.length);

              return (
                <div
                  key={cell.dateStr}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedDate(cell.dateStr)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedDate(cell.dateStr);
                    }
                  }}
                  aria-label={`${cell.dateStr} ${bsShort}, ${dayBookings.length} booking${
                    dayBookings.length === 1 ? "" : "s"
                  }`}
                  className={`group relative min-h-[68px] sm:min-h-[118px] p-1.5 sm:p-2.5 flex flex-col gap-1.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400 ${
                    !cell.inCurrentMonth
                      ? "bg-black/60 opacity-40"
                      : hasStudioClosure
                      ? "bg-rose-950/20 hover:bg-rose-950/30"
                      : "bg-zinc-950 hover:bg-white/[0.03]"
                  } ${
                    isSelected
                      ? "ring-2 ring-inset ring-white/80 bg-white/[0.06]"
                      : ""
                  }`}
                >
                  {/* Top Row: AD Day + Nepali BS Date */}
                  <div className="flex items-start justify-between gap-1">
                    <div className="flex flex-col">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full text-xs sm:text-sm font-mono font-semibold ${
                          isToday
                            ? "bg-emerald-500 text-black font-bold shadow-sm shadow-emerald-500/40"
                            : "text-white/90"
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {bsShort && (
                        <>
                          <span className="sm:hidden text-[9px] font-mono text-white/40 leading-tight mt-0.5 truncate">
                            {bsCompact}
                          </span>
                          <span className="hidden sm:inline text-[10px] font-mono text-[#C5A059]/75 leading-tight mt-0.5 truncate">
                            {bsShort}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Desktop Hover Quick + Book Button */}
                    <button
                      type="button"
                      title={`Book on ${cell.dateStr}`}
                      aria-label={`Quick book on ${cell.dateStr}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDate(cell.dateStr);
                        onOpenManualBooking({
                          date: cell.dateStr,
                          artist: activeArtistPrefill,
                        });
                      }}
                      className="hidden sm:flex opacity-0 group-hover:opacity-100 focus:opacity-100 w-6 h-6 rounded-lg bg-white/10 hover:bg-emerald-500 hover:text-black text-white/70 items-center justify-center transition-all cursor-pointer shrink-0"
                    >
                      <Plus size={12} strokeWidth={2.5} />
                    </button>
                  </div>

                  {/* Mobile Compact Dots (< sm) */}
                  <div className="sm:hidden flex flex-wrap items-center gap-1 mt-auto pt-1">
                    {hasStudioClosure && (
                      <span className="w-2 h-2 rounded-full bg-rose-400" />
                    )}
                    {dayBlocks
                      .filter((blk) => blk.scope === "artist")
                      .slice(0, 2)
                      .map((blk) => (
                        <span
                          key={blk.id}
                          className="w-2 h-2 rounded-full bg-purple-400"
                        />
                      ))}
                    {dayBookings.slice(0, 4).map((b) => (
                      <span
                        key={b._id}
                        className={`w-2 h-2 rounded-full ${
                          b.status === "confirmed"
                            ? "bg-emerald-400"
                            : b.status === "hold"
                            ? "bg-[#C5A059]"
                            : b.status === "completed"
                            ? "bg-white/40"
                            : "bg-sky-400"
                        }`}
                      />
                    ))}
                  </div>

                  {/* Desktop / Tablet Appointment & Off-Day Pills (>= sm) */}
                  <div className="hidden sm:flex flex-col gap-1 mt-0.5 min-w-0">
                    {dayBlocks.slice(0, 2).map((blk) => (
                      <div
                        key={blk.id}
                        className={`px-1.5 py-0.5 rounded-md border text-[10px] font-sans font-medium truncate ${getBlockChipStyle(
                          blk
                        )}`}
                        title={`${blk.approvalStatus === "pending" ? "[Pending Approval] " : ""}${
                          blk.artistName ? `${blk.artistName}: ` : ""
                        }${blk.title}`}
                      >
                        {blk.approvalStatus === "pending" ? "Pending · " : ""}
                        {blk.scope === "artist" && blk.artistName
                          ? `${blk.artistName.split(" ")[0]} · ${blk.title}`
                          : blk.title}
                      </div>
                    ))}

                    {visibleBookings.map((b) => {
                      const shortTime = formatShortChipTime(b.requestedTimeSlot);
                      return (
                        <div
                          key={b._id}
                          className={`px-1.5 py-0.5 rounded-md border text-[10px] font-sans truncate flex items-center gap-1 ${getBookingChipStyle(
                            b.status
                          )}`}
                          title={`${b.clientName} • ${formatTimeSlotDisplay(
                            b.requestedTimeSlot
                          )} • ${b.preferredArtist || "Any Artist"}`}
                        >
                          {shortTime && (
                            <span className="font-mono text-[9px] opacity-80 shrink-0">
                              {shortTime}
                            </span>
                          )}
                          <span className="truncate font-medium">{b.clientName}</span>
                        </div>
                      );
                    })}

                    {overflowCount > 0 && (
                      <span className="text-[10px] font-mono text-white/50 px-1">
                        +{overflowCount} more
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT: Selected Day Inspector Panel */}
        <aside className="xl:col-span-4 xl:sticky xl:top-24 bg-zinc-950/90 border border-white/10 rounded-3xl p-5 sm:p-6 flex flex-col gap-5 shadow-2xl">
          {/* Selected Date Header */}
          <div className="flex flex-col gap-1.5 pb-4 border-b border-white/10">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">
                {selectedDate === todayStr ? "Today" : selectedDayOfWeek}
              </span>
              <button
                type="button"
                onClick={() => onSelectDaySchedule(selectedDate)}
                className="text-[11px] font-sans text-white/60 hover:text-white inline-flex items-center gap-1 underline underline-offset-4 cursor-pointer"
              >
                <CalendarDays size={12} />
                <span>Full Day View</span>
              </button>
            </div>
            <h3 className="font-serif text-2xl text-white leading-snug">
              {formatDateLabel(selectedDate, {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </h3>
            {formatBsFull(selectedDate) && (
              <span className="text-xs font-mono text-[#C5A059]">
                {formatBsFull(selectedDate)}
              </span>
            )}
          </div>

          {/* Primary Day Actions */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() =>
                onOpenManualBooking({
                  date: selectedDate,
                  artist: activeArtistPrefill,
                })
              }
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-sans font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus size={14} strokeWidth={2.5} />
              <span>Book Date</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenBlockModal({
                  date: selectedDate,
                  artistName: activeArtistPrefill,
                })
              }
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white text-xs font-sans font-semibold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <CalendarOff size={14} className="text-rose-300" />
              <span>{isArtist ? "Apply Leave" : "Off / Holiday"}</span>
            </button>
          </div>

          {/* Regular Weekly Closed / Settings Blocked Notice */}
          {(isRegularClosedDay || isSettingsBlockedDay) && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200 flex items-center gap-2">
              <Building2 size={14} className="text-rose-400 shrink-0" />
              <span>
                {isSettingsBlockedDay
                  ? "Blocked in Studio Info (Online booking paused)"
                  : `Regular weekly off day (${selectedDayOfWeek}s)`}
              </span>
            </div>
          )}

          {/* Off Days / Holidays / Conventions on Selected Date */}
          {selectedDayBlocks.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-[10px] font-mono uppercase tracking-widest text-white/45">
                Off Days &amp; Studio Notes ({selectedDayBlocks.length})
              </span>
              {selectedDayBlocks.map((blk) => (
                <div
                  key={blk.id}
                  className={`p-3 rounded-xl border flex items-start justify-between gap-2.5 ${getBlockChipStyle(
                    blk
                  )}`}
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      {blk.blockType === "holiday" ? (
                        <Sparkles size={12} />
                      ) : blk.blockType === "convention" ? (
                        <Flag size={12} />
                      ) : blk.blockType === "partial" ? (
                        <Clock size={12} />
                      ) : (
                        <CalendarOff size={12} />
                      )}
                      <span className="truncate">
                        {blk.approvalStatus === "pending" ? "Pending: " : ""}
                        {blk.title}
                      </span>
                    </div>
                    <span className="text-[10px] opacity-80">
                      {blk.scope === "studio"
                        ? "Whole Studio"
                        : blk.artistName || "Resident Artist"}
                      {blk.approvalStatus === "pending" ? " • Awaiting Admin Approval" : ""}
                      {blk.notes ? ` • ${blk.notes}` : ""}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isArtist && blk.approvalStatus === "pending" && onReviewBlock && (
                      <>
                        <button
                          type="button"
                          aria-label={`Approve ${blk.title}`}
                          title="Approve leave"
                          onClick={() => void onReviewBlock([blk.id], "approved")}
                          className="p-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-black transition-colors cursor-pointer"
                        >
                          <CheckCircle2 size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Decline ${blk.title}`}
                          title="Decline leave"
                          onClick={() => void onReviewBlock([blk.id], "declined")}
                          className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white transition-colors cursor-pointer"
                        >
                          <XCircle size={13} />
                        </button>
                      </>
                    )}
                    {canDeleteBlock(blk) && (
                      <button
                        type="button"
                        aria-label={`Remove ${blk.title}`}
                        disabled={deletingBlockId === blk.id}
                        onClick={() => void handleDeleteBlockClick(blk.id)}
                        className="p-1.5 rounded-lg hover:bg-black/30 opacity-75 hover:opacity-100 transition-opacity cursor-pointer shrink-0 disabled:opacity-30"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Appointments on Selected Date */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-widest text-white/45">
                Appointments ({selectedDayBookings.length})
              </span>
            </div>

            {selectedDayBookings.length === 0 ? (
              <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-white/10 bg-black/40 flex flex-col items-center gap-2">
                <CalendarDays size={22} className="text-white/25" />
                <p className="text-xs text-white/45">
                  No appointments scheduled for this date.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5 max-h-[460px] overflow-y-auto pr-0.5">
                {selectedDayBookings.map((b) => {
                  const isHold = b.status === "hold";
                  const isPending = b.status === "pending" || !b.status;
                  return (
                    <div
                      key={b._id}
                      className="p-3.5 rounded-2xl bg-black/60 border border-white/10 hover:border-white/20 transition-colors flex flex-col gap-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-serif text-base text-white truncate">
                              {b.clientName}
                            </span>
                            {b.bookingSource === "walk-in" && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-500/15 border border-blue-400/30 text-[9px] font-mono uppercase text-blue-200">
                                <Footprints size={9} /> Walk-in
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-white/50 mt-0.5 flex items-center gap-1.5">
                            <Clock size={11} className="shrink-0" />
                            <span className="truncate">
                              {formatTimeSlotDisplay(b.requestedTimeSlot)}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-full border text-[9px] font-sans font-bold uppercase tracking-wider shrink-0 inline-flex items-center gap-1 ${getBookingChipStyle(
                            b.status
                          )}`}
                        >
                          {isHold && <PauseCircle size={10} />}
                          <span>
                            {isHold
                              ? "Hold"
                              : b.status === "confirmed"
                              ? "Confirmed"
                              : b.status === "completed"
                              ? "Done"
                              : "Pending"}
                          </span>
                        </span>
                      </div>

                      <div className="text-[11px] text-white/60 flex flex-wrap gap-x-2.5 gap-y-0.5">
                        <span className="text-white/80 font-medium">
                          {b.preferredArtist || "Any Resident Artist"}
                        </span>
                        {(b.placement || b.size) && (
                          <span className="text-white/45">
                            • {[b.placement, b.size].filter(Boolean).join(" / ")}
                          </span>
                        )}
                      </div>

                      {b.concept && (
                        <p className="text-[11px] text-white/50 line-clamp-2 leading-relaxed">
                          {b.concept}
                        </p>
                      )}

                      {((b.depositAmount || 0) > 0 ||
                        (b.finalPayment || 0) > 0 ||
                        (b.tipAmount || 0) > 0) && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                          {(b.depositAmount || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-[#C5A059]/15 border border-[#C5A059]/30 text-[#F3DA9A]">
                              Dep: {formatNpr(b.depositAmount)}
                              {b.depositStatus === "forfeited"
                                ? " (Forfeited)"
                                : b.depositStatus === "refunded"
                                ? " (Refunded)"
                                : ""}
                            </span>
                          )}
                          {(b.finalPayment || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                              Paid: {formatNpr(b.finalPayment)}
                            </span>
                          )}
                          {(b.tipAmount || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-white/10 border border-white/15 text-white/80">
                              Tip: {formatNpr(b.tipAmount)}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Quick Row Actions */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
                        {!isArtist && (isPending || isHold) && (
                          <button
                            type="button"
                            onClick={() => onRequestConfirm(b)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-black border border-emerald-500/30 text-[10px] font-sans font-bold uppercase tracking-wider inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <CheckCircle2 size={12} />
                            <span>{isHold ? "Confirm Deposit" : "Confirm"}</span>
                          </button>
                        )}

                        {!isArtist && b.status === "confirmed" && (
                          <button
                            type="button"
                            onClick={() => onCompleteSession(b)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-[10px] font-sans font-bold uppercase tracking-wider inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Banknote size={12} />
                            <span>Complete &amp; Pay</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onEditBooking(b)}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-white/75 hover:text-white text-[10px] font-sans uppercase tracking-wider inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Edit3 size={11} />
                          <span>Edit</span>
                        </button>

                        {!isArtist && (
                          <button
                            type="button"
                            title="Add next consecutive day for multi-day sleeve"
                            onClick={() =>
                              onOpenManualBooking({
                                date: shiftDateString(selectedDate, 1),
                                artist: b.preferredArtist,
                                clientName: b.clientName,
                                clientPhone: b.clientPhone,
                                clientEmail: b.clientEmail,
                                placement: b.placement,
                                size: b.size,
                                concept: b.concept,
                                status: b.status === "hold" ? "hold" : "confirmed",
                              })
                            }
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#C5A059]/10 hover:bg-[#C5A059]/25 border border-[#C5A059]/30 text-[#F3DA9A] text-[10px] font-sans uppercase tracking-wider inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <CopyPlus size={11} />
                            <span>+ Next Day</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
