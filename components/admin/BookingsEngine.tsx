"use client";

import { useState, useMemo, useRef } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  Plus,
  Search,
  X,
  List,
  Calendar,
  CalendarDays,
  CalendarOff,
  CalendarCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Archive,
  RotateCcw,
  Trash2,
  Edit3,
  Sparkles,
  RefreshCw,
  MessageSquare,
  Mail,
  Phone,
  Footprints,
  Globe,
  Tag,
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  User,
  Check,
  Send,
  PauseCircle,
  CopyPlus,
  Receipt,
  Banknote,
} from "lucide-react";
import { imageUrl, type Booking, type Artist } from "@/lib/supabase/queries";
import type {
  CalendarBlock,
  SettlementEntry,
  SettlementEntryType,
} from "@/types/supabase";
import { formatBsFull, formatBsShort } from "@/lib/nepali-date";
import { formatNpr, getPaymentMethodLabel } from "@/lib/finance";
import StudioBookingCalendar from "@/components/admin/StudioBookingCalendar";
import StudioSettlementView from "@/components/admin/StudioSettlementView";
import type { ManualBookingPrefill } from "@/components/ui/ManualBookingModal";
import {
  getStudioDateString,
  getDayOfWeekForDate,
  formatDateLabel,
  formatMinutesTo12H,
  formatDurationLabel,
  parseTimeToMinutes,
  shiftDateString,
  normalizeArtistKey,
  isSpecificArtistPreference,
  parseSlotRangeMinutes,
  isUnassignedTimeSlot,
  formatTimeSlotDisplay,
  detectSlotConflicts,
} from "@/lib/slots";
import {
  createWhatsAppWebLink,
  generateWhatsAppMessage,
  type BookingEmailEvent,
  type StudioInfo,
} from "@/lib/notifications";
import CustomSelect from "@/components/ui/CustomSelect";
import AdminPaginationBar from "@/components/admin/AdminPaginationBar";

export interface BookingsEngineSettings {
  studioName: string;
  phone: string;
  email: string;
  address: string;
  googleMapsUrl: string;
  openTime: string;
  closeTime: string;
  slotDuration: number;
  bufferMinutes: number;
  maxBookingsPerSlot: number;
  closedDays: string[];
  blockedDates: string[];
  isTemporarilyClosed: boolean;
  closureReason: string;
}

interface BookingsEngineProps {
  bookings: Booking[];
  artists: Artist[];
  calendarBlocks: CalendarBlock[];
  settlementEntries: SettlementEntry[];
  settings: BookingsEngineSettings;
  isAdmin: boolean;
  isArtist: boolean;
  currentArtistName?: string;
  initialArtistFilter?: string;
  isUpdatingBooking: string | null;
  onOpenManualBooking: (prefill?: ManualBookingPrefill) => void;
  onOpenBlockModal: (prefill?: { date?: string; artistName?: string }) => void;
  onDeleteBlock: (blockId: string) => Promise<void>;
  onDeleteBlocks?: (blockIds: string[]) => Promise<void>;
  onReviewBlock?: (
    blockIds: string[],
    decision: "approved" | "declined",
    reviewNote?: string
  ) => Promise<void>;
  onAddSettlementEntry: (entry: {
    entryMonth: string;
    artistName: string;
    entryType: SettlementEntryType;
    label: string;
    amount: number;
    entryDate: string;
    notes: string;
  }) => Promise<boolean>;
  onDeleteSettlementEntry: (id: string) => Promise<void>;
  onUpdateStatus: (id: string, status: Booking["status"]) => void;
  onRequestConfirm: (booking: Booking) => void;
  onCompleteSession: (booking: Booking) => void;
  onEditBooking: (booking: Booking) => void;
  onPreviewBooking: (booking: Booking) => void;
  onArchiveBooking: (id: string) => void;
  onRestoreBooking: (id: string) => void;
  onDeleteBooking: (id: string) => void;
  onExpandImage: (url: string) => void;
}

const PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

type StatusFilter = "all" | "pending" | "hold" | "confirmed" | "completed" | "cancelled" | "archived";
type DateScope = "upcoming" | "today" | "past" | "all";

function isHistoryStatusTab(tab: StatusFilter): boolean {
  return tab === "completed" || tab === "cancelled" || tab === "archived";
}

function isLiveBooking(b: Booking): boolean {
  return b.status === "pending" || b.status === "hold" || b.status === "confirmed" || !b.status;
}

function matchesSearchQuery(b: Booking, q: string): boolean {
  if (!q) return true;
  const haystack = [
    b.clientName,
    b.bookingRef,
    b.clientPhone,
    b.clientEmail,
    b.preferredArtist,
    b.placement,
    b.concept,
    b.referredByName,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

export default function BookingsEngine({
  bookings,
  artists,
  calendarBlocks,
  settlementEntries,
  settings,
  isAdmin,
  isArtist,
  currentArtistName,
  initialArtistFilter,
  isUpdatingBooking,
  onOpenManualBooking,
  onOpenBlockModal,
  onDeleteBlock,
  onDeleteBlocks,
  onReviewBlock,
  onAddSettlementEntry,
  onDeleteSettlementEntry,
  onUpdateStatus,
  onRequestConfirm,
  onCompleteSession,
  onEditBooking,
  onPreviewBooking,
  onArchiveBooking,
  onRestoreBooking,
  onDeleteBooking,
  onExpandImage,
}: BookingsEngineProps) {
  const todayStr = getStudioDateString(0);

  const [viewMode, setViewMode] = useState<
    "calendar" | "schedule" | "list" | "settlement"
  >("calendar");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [walkInsOnly, setWalkInsOnly] = useState<boolean>(false);
  // Live tabs default to "upcoming" (Today + Future); history tabs auto-switch to "all"
  const [dateScope, setDateScope] = useState<DateScope>("upcoming");
  const [artistFilter, setArtistFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [scheduleDate, setScheduleDate] = useState<string>(todayStr);
  const listTopRef = useRef<HTMLDivElement | null>(null);

  const goToPage = (nextPage: number) => {
    setCurrentPage(nextPage);
    if (typeof window !== "undefined" && listTopRef.current) {
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      listTopRef.current.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "start",
      });
    }
  };

  const updatePageSize = (nextSize: number) => {
    setPageSize(nextSize);
    setCurrentPage(1);
  };

  const defaultDateScopeForTab: DateScope = isHistoryStatusTab(statusFilter)
    ? "all"
    : "upcoming";

  const updateStatusFilter = (next: StatusFilter) => {
    setStatusFilter(next);
    setDateScope(isHistoryStatusTab(next) ? "all" : "upcoming");
    setCurrentPage(1);
  };
  const toggleWalkInsOnly = () => {
    setWalkInsOnly((prev) => !prev);
    setCurrentPage(1);
  };
  const updateDateScope = (next: DateScope) => {
    setDateScope(next);
    setCurrentPage(1);
  };
  const updateArtistFilter = (next: string) => {
    setArtistFilter(next);
    setCurrentPage(1);
  };
  const updateSearchQuery = (next: string) => {
    setSearchQuery(next);
    setCurrentPage(1);
  };
  const clearSecondaryFilters = () => {
    setWalkInsOnly(false);
    setDateScope(defaultDateScopeForTab);
    setArtistFilter("all");
    setSearchQuery("");
    setCurrentPage(1);
  };

  const studioInfo: StudioInfo = useMemo(
    () => ({
      studioName: settings.studioName,
      phone: settings.phone,
      email: settings.email,
      address: settings.address,
      googleMapsUrl: settings.googleMapsUrl,
    }),
    [settings.studioName, settings.phone, settings.email, settings.address, settings.googleMapsUrl]
  );

  // Non-archived vs archived bookings
  const nonArchivedBookings = useMemo(
    () => bookings.filter((b) => b.isArchived !== true),
    [bookings]
  );
  const archivedBookings = useMemo(
    () => bookings.filter((b) => b.isArchived === true),
    [bookings]
  );
  // Live active work queue = ONLY Pending + Confirmed (never Completed or Cancelled)
  const liveQueueBookings = useMemo(
    () => nonArchivedBookings.filter(isLiveBooking),
    [nonArchivedBookings]
  );

  const counts = useMemo(
    () => ({
      all: liveQueueBookings.length,
      pending: nonArchivedBookings.filter((b) => b.status === "pending" || !b.status).length,
      hold: nonArchivedBookings.filter((b) => b.status === "hold").length,
      confirmed: nonArchivedBookings.filter((b) => b.status === "confirmed").length,
      completed: nonArchivedBookings.filter((b) => b.status === "completed").length,
      cancelled: nonArchivedBookings.filter((b) => b.status === "cancelled").length,
      archived: archivedBookings.length,
    }),
    [liveQueueBookings, nonArchivedBookings, archivedBookings]
  );

  // Past open bookings that staff may have forgotten to mark Completed or Cancelled
  const overdueOpenCount = useMemo(() => {
    if (isHistoryStatusTab(statusFilter)) return 0;
    return liveQueueBookings.filter((b) => {
      if ((b.requestedDate || "") >= todayStr) return false;
      if (statusFilter === "pending") return b.status === "pending" || !b.status;
      if (statusFilter === "hold") return b.status === "hold";
      if (statusFilter === "confirmed") return b.status === "confirmed";
      return true;
    }).length;
  }, [liveQueueBookings, statusFilter, todayStr]);

  // Deduplicated Artist Filter options
  const artistFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of artists) {
      if (a.name?.trim()) {
        map.set(normalizeArtistKey(a.name), a.name.trim());
      }
    }
    for (const b of bookings) {
      if (isSpecificArtistPreference(b.preferredArtist) && b.preferredArtist) {
        const key = normalizeArtistKey(b.preferredArtist);
        if (!map.has(key)) map.set(key, b.preferredArtist.trim());
      }
    }
    return [
      { value: "all", label: "All Artists" },
      { value: "__any__", label: "Any Resident Artist (Unassigned)" },
      ...Array.from(map.entries()).map(([key, label]) => ({ value: key, label })),
    ];
  }, [artists, bookings]);

  // Filtered + Context-Sorted list for List View
  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const base =
      statusFilter === "archived"
        ? archivedBookings
        : statusFilter === "all"
        ? liveQueueBookings
        : nonArchivedBookings.filter((b) => {
            if (statusFilter === "pending") return b.status === "pending" || !b.status;
            return b.status === statusFilter;
          });

    const matched = base.filter((b) => {
      if (walkInsOnly && b.bookingSource !== "walk-in") {
        return false;
      }

      if (dateScope !== "all") {
        const d = b.requestedDate || "";
        if (dateScope === "today" && d !== todayStr) return false;
        if (dateScope === "upcoming" && d < todayStr) return false;
        if (dateScope === "past" && d >= todayStr) return false;
      }

      if (!isArtist && artistFilter !== "all") {
        if (artistFilter === "__any__") {
          if (isSpecificArtistPreference(b.preferredArtist)) return false;
        } else if (normalizeArtistKey(b.preferredArtist) !== artistFilter) {
          return false;
        }
      }

      return matchesSearchQuery(b, q);
    });

    // Context-aware sort:
    // - Live tabs (All Active / Pending / Confirmed): soonest session first (top-to-bottom desk workflow)
    // - History tabs (Completed / Cancelled / Archived): most recent session first
    const descending = isHistoryStatusTab(statusFilter);
    return [...matched].sort((a, b) => {
      const dateA = a.requestedDate || "";
      const dateB = b.requestedDate || "";
      if (dateA !== dateB) {
        return descending ? dateB.localeCompare(dateA) : dateA.localeCompare(dateB);
      }

      const startA = parseSlotRangeMinutes(a.requestedTimeSlot || "")?.startMinutes ?? 9999;
      const startB = parseSlotRangeMinutes(b.requestedTimeSlot || "")?.startMinutes ?? 9999;
      if (startA !== startB) {
        return descending ? startB - startA : startA - startB;
      }

      return (b.submittedAt || "").localeCompare(a.submittedAt || "");
    });
  }, [
    statusFilter,
    archivedBookings,
    liveQueueBookings,
    nonArchivedBookings,
    walkInsOnly,
    dateScope,
    todayStr,
    isArtist,
    artistFilter,
    searchQuery,
  ]);

  // Cross-tab search discovery when search yields 0 results in the current view
  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || filteredBookings.length > 0) return [];

    const suggestions: Array<{
      label: string;
      count: number;
      targetStatus: StatusFilter;
      targetDateScope: DateScope;
    }> = [];

    const pastOpenMatches = liveQueueBookings.filter(
      (b) => (b.requestedDate || "") < todayStr && matchesSearchQuery(b, q)
    ).length;
    if (pastOpenMatches > 0 && !(statusFilter === "all" && dateScope === "past")) {
      suggestions.push({
        label: "Past Active",
        count: pastOpenMatches,
        targetStatus: "all",
        targetDateScope: "past",
      });
    }

    const upcomingOpenMatches = liveQueueBookings.filter(
      (b) => (b.requestedDate || "") >= todayStr && matchesSearchQuery(b, q)
    ).length;
    if (upcomingOpenMatches > 0 && isHistoryStatusTab(statusFilter)) {
      suggestions.push({
        label: "All Active",
        count: upcomingOpenMatches,
        targetStatus: "all",
        targetDateScope: "upcoming",
      });
    }

    const completedMatches = nonArchivedBookings.filter(
      (b) => b.status === "completed" && matchesSearchQuery(b, q)
    ).length;
    if (completedMatches > 0 && statusFilter !== "completed") {
      suggestions.push({
        label: "Completed",
        count: completedMatches,
        targetStatus: "completed",
        targetDateScope: "all",
      });
    }

    const cancelledMatches = nonArchivedBookings.filter(
      (b) => b.status === "cancelled" && matchesSearchQuery(b, q)
    ).length;
    if (cancelledMatches > 0 && statusFilter !== "cancelled") {
      suggestions.push({
        label: "Cancelled",
        count: cancelledMatches,
        targetStatus: "cancelled",
        targetDateScope: "all",
      });
    }

    const archivedMatches = archivedBookings.filter((b) => matchesSearchQuery(b, q)).length;
    if (archivedMatches > 0 && statusFilter !== "archived") {
      suggestions.push({
        label: "Archived",
        count: archivedMatches,
        targetStatus: "archived",
        targetDateScope: "all",
      });
    }

    return suggestions;
  }, [
    searchQuery,
    filteredBookings.length,
    liveQueueBookings,
    nonArchivedBookings,
    archivedBookings,
    todayStr,
    statusFilter,
    dateScope,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedBookings = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredBookings.slice(start, start + pageSize);
  }, [filteredBookings, safePage, pageSize]);

  const hasSecondaryFilters =
    walkInsOnly ||
    dateScope !== defaultDateScopeForTab ||
    artistFilter !== "all" ||
    searchQuery.trim().length > 0;

  // Day Schedule computations (clean chronological studio diary — no rigid preset boxes)
  const studioHoursLabel = useMemo(() => {
    const openM = parseTimeToMinutes(settings.openTime || "10:00", 10 * 60);
    const closeM = parseTimeToMinutes(settings.closeTime || "20:00", 20 * 60);
    return `${formatMinutesTo12H(openM)} – ${formatMinutesTo12H(closeM)}`;
  }, [settings.openTime, settings.closeTime]);

  const scheduleDayOfWeek = getDayOfWeekForDate(scheduleDate);
  const scheduleClosedNotice = useMemo(() => {
    if (settings.isTemporarilyClosed) {
      return settings.closureReason || "Studio is marked temporarily closed.";
    }
    if (settings.blockedDates.includes(scheduleDate)) {
      return "This date is marked as a blocked holiday / private event.";
    }
    if (settings.closedDays.includes(scheduleDayOfWeek)) {
      return `Studio is regularly closed on ${scheduleDayOfWeek}s.`;
    }
    return null;
  }, [
    settings.isTemporarilyClosed,
    settings.closureReason,
    settings.blockedDates,
    settings.closedDays,
    scheduleDate,
    scheduleDayOfWeek,
  ]);

  const dayScheduleData = useMemo(() => {
    const dayActive = nonArchivedBookings.filter(
      (b) => b.requestedDate === scheduleDate && b.status !== "cancelled"
    );
    const dayCancelled = nonArchivedBookings.filter(
      (b) => b.requestedDate === scheduleDate && b.status === "cancelled"
    );

    const unassignedRequests: Booking[] = [];
    const scheduledSessions: Booking[] = [];

    for (const b of dayActive) {
      const slot = (b.requestedTimeSlot || "").trim();
      if (isUnassignedTimeSlot(slot)) {
        unassignedRequests.push(b);
      } else {
        scheduledSessions.push(b);
      }
    }

    // Sort scheduled sessions chronologically: exact timed ranges first (earliest → latest),
    // then immediate walk-ins / custom notes by submission time
    scheduledSessions.sort((a, b) => {
      const rangeA = parseSlotRangeMinutes(a.requestedTimeSlot || "");
      const rangeB = parseSlotRangeMinutes(b.requestedTimeSlot || "");
      const startA = rangeA ? rangeA.startMinutes : 9999;
      const startB = rangeB ? rangeB.startMinutes : 9999;
      if (startA !== startB) return startA - startB;
      return (a.submittedAt || "").localeCompare(b.submittedAt || "");
    });

    const pendingCount = dayActive.filter((b) => b.status === "pending" || !b.status).length;
    const holdCount = dayActive.filter((b) => b.status === "hold").length;
    const confirmedCount = dayActive.filter((b) => b.status === "confirmed").length;
    const dayBlocks = calendarBlocks.filter(
      (blk) => blk.blockDate === scheduleDate && blk.approvalStatus !== "declined"
    );

    return {
      totalActive: dayActive.length,
      pendingCount,
      holdCount,
      confirmedCount,
      unassignedRequests,
      scheduledSessions,
      dayCancelled,
      dayBlocks,
    };
  }, [nonArchivedBookings, calendarBlocks, scheduleDate]);

  const buildBookingWhatsAppLink = (b: Booking) => {
    if (!b.clientPhone) return "";
    const status = b.status || "pending";
    const event: BookingEmailEvent =
      status === "confirmed"
        ? "confirmed"
        : status === "completed"
        ? "completed"
        : status === "cancelled"
        ? "cancelled"
        : "received";

    const message = generateWhatsAppMessage(
      event,
      {
        bookingRef: b.bookingRef,
        clientName: b.clientName,
        clientEmail: b.clientEmail,
        clientPhone: b.clientPhone,
        requestedDate: b.requestedDate,
        requestedTimeSlot: b.requestedTimeSlot,
        preferredArtist: b.preferredArtist,
        placement: b.placement,
        size: b.size,
        concept: b.concept,
      },
      studioInfo
    );
    return createWhatsAppWebLink(b.clientPhone, message);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col gap-8"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row justify-between lg:items-end gap-5">
        <div className="flex flex-col gap-2">
          <span className="font-sans text-[10px] uppercase tracking-[0.3em] text-emerald-400 font-semibold">
            Studio Appointments & Pipeline
          </span>
          <h1 className="text-3xl md:text-5xl font-serif">
            Studio Bookings <span className="italic">Engine.</span>
          </h1>
          <p className="text-white/50 font-sans text-sm font-light max-w-2xl">
            Review client requests, assign session times &amp; artists, and manage your daily studio schedule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto">
          {/* View Mode Switcher */}
          <div
            role="tablist"
            aria-label="Booking workspace view"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white/5 border border-white/10"
          >
            <button
              type="button"
              role="tab"
              data-testid="booking-view-calendar"
              aria-selected={viewMode === "calendar"}
              onClick={() => setViewMode("calendar")}
              className={`min-h-[40px] px-3 sm:px-3.5 py-2 rounded-lg text-xs font-sans uppercase tracking-wider font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === "calendar"
                  ? "bg-white text-black shadow-sm"
                  : "text-white/60 hover:text-white"
              }`}
            >
              <Calendar size={14} />
              <span>Month Calendar</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="booking-view-schedule"
              aria-selected={viewMode === "schedule"}
              onClick={() => setViewMode("schedule")}
              className={`min-h-[40px] px-3 sm:px-3.5 py-2 rounded-lg text-xs font-sans uppercase tracking-wider font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === "schedule"
                  ? "bg-white text-black shadow-sm"
                  : "text-white/60 hover:text-white"
              }`}
            >
              <CalendarDays size={14} />
              <span>Day Schedule</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="booking-view-list"
              aria-selected={viewMode === "list"}
              onClick={() => setViewMode("list")}
              className={`min-h-[40px] px-3 sm:px-3.5 py-2 rounded-lg text-xs font-sans uppercase tracking-wider font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === "list"
                  ? "bg-white text-black shadow-sm"
                  : "text-white/60 hover:text-white"
              }`}
            >
              <List size={14} />
              <span>List View</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="booking-view-settlement"
              aria-selected={viewMode === "settlement"}
              onClick={() => setViewMode("settlement")}
              className={`min-h-[40px] px-3 sm:px-3.5 py-2 rounded-lg text-xs font-sans uppercase tracking-wider font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === "settlement"
                  ? "bg-[#C5A059] text-black shadow-sm"
                  : "text-[#F3DA9A]/75 hover:text-[#F3DA9A]"
              }`}
            >
              <Receipt size={14} />
              <span>Settlement</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onOpenManualBooking()}
            className="min-h-[44px] bg-emerald-500 hover:bg-emerald-400 text-black text-xs px-5 py-3 rounded-xl font-sans uppercase tracking-wider font-bold flex items-center gap-2 transition-colors shadow-lg shadow-emerald-500/20 cursor-pointer"
          >
            <Plus size={16} strokeWidth={2.5} />
            <span>{isArtist ? "Book Client" : "New Manual Entry"}</span>
          </button>
        </div>
      </div>

      {/* ================================================================ */}
      {/* VIEW 0: MONTH CALENDAR (FULL STUDIO & ARTIST CALENDAR + BS DATE) */}
      {/* ================================================================ */}
      {viewMode === "calendar" && (
        <StudioBookingCalendar
          bookings={bookings}
          artists={artists}
          calendarBlocks={calendarBlocks}
          closedDays={settings.closedDays}
          blockedDates={settings.blockedDates}
          isAdmin={isAdmin}
          isArtist={isArtist}
          currentArtistName={currentArtistName}
          initialArtistFilter={initialArtistFilter}
          onSelectDaySchedule={(date) => {
            setScheduleDate(date);
            setViewMode("schedule");
          }}
          onOpenManualBooking={onOpenManualBooking}
          onOpenBlockModal={onOpenBlockModal}
          onDeleteBlock={onDeleteBlock}
          onDeleteBlocks={onDeleteBlocks}
          onReviewBlock={onReviewBlock}
          onRequestConfirm={onRequestConfirm}
          onCompleteSession={onCompleteSession}
          onEditBooking={onEditBooking}
        />
      )}

      {/* ================================================================ */}
      {/* VIEW 3: MONTHLY ARTIST SETTLEMENT & PAYOUT LEDGER                */}
      {/* ================================================================ */}
      {viewMode === "settlement" && (
        <StudioSettlementView
          bookings={bookings}
          artists={artists}
          settlementEntries={settlementEntries}
          isArtist={isArtist}
          currentArtistName={currentArtistName}
          onAddEntry={onAddSettlementEntry}
          onDeleteEntry={onDeleteSettlementEntry}
          onEditBooking={onEditBooking}
          onCompleteSession={onCompleteSession}
        />
      )}

      {/* ================================================================ */}
      {/* VIEW 1: DAY SCHEDULE (DAILY STUDIO DIARY)                        */}
      {/* ================================================================ */}
      {viewMode === "schedule" && (
        <div className="flex flex-col gap-6">
          {/* Date Stepper Bar */}
          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                aria-label="Previous day"
                onClick={() => setScheduleDate((d) => shiftDateString(d, -1))}
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>

              <button
                type="button"
                onClick={() => setScheduleDate(todayStr)}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-sans uppercase tracking-wider font-semibold border transition-colors cursor-pointer ${
                  scheduleDate === todayStr
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                    : "bg-white/5 text-white/70 hover:text-white border-white/10 hover:bg-white/10"
                }`}
              >
                Today
              </button>

              <button
                type="button"
                aria-label="Next day"
                onClick={() => setScheduleDate((d) => shiftDateString(d, 1))}
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>

              <input
                type="date"
                aria-label="Jump to date"
                value={scheduleDate}
                onChange={(e) => {
                  if (e.target.value) setScheduleDate(e.target.value);
                }}
                className="min-h-[44px] bg-black/70 border border-white/15 focus:border-white/40 rounded-xl px-3.5 py-2 text-white text-xs font-mono focus:outline-none cursor-pointer [color-scheme:dark]"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
              <div className="text-left md:text-right">
                <div className="font-serif text-lg sm:text-xl text-white">
                  {formatDateLabel(scheduleDate, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                  {formatBsFull(scheduleDate) && (
                    <span className="ml-2 text-xs font-mono text-[#C5A059] align-middle">
                      • {formatBsFull(scheduleDate)}
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono text-white/45 flex flex-wrap md:justify-end gap-x-3 gap-y-0.5">
                  <span>
                    {dayScheduleData.totalActive} session{dayScheduleData.totalActive === 1 ? "" : "s"}
                  </span>
                  <span>•</span>
                  <span className="text-emerald-400">{dayScheduleData.confirmedCount} confirmed</span>
                  {dayScheduleData.holdCount > 0 && (
                    <>
                      <span>•</span>
                      <span className="text-[#F3DA9A]">{dayScheduleData.holdCount} hold</span>
                    </>
                  )}
                  <span>•</span>
                  <span className="text-amber-300">{dayScheduleData.pendingCount} pending</span>
                  <span>•</span>
                  <span>Open {studioHoursLabel}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Per-Artist Off Days / Studio Holidays / Convention Blocks on this Day */}
          {dayScheduleData.dayBlocks.length > 0 && (
            <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {dayScheduleData.dayBlocks.map((blk) => (
                    <span
                      key={blk.id}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-sans ${
                        blk.approvalStatus === "pending"
                          ? "bg-amber-500/15 border-amber-400/45 border-dashed text-amber-200"
                          : blk.scope === "studio" || blk.blockType === "holiday"
                          ? "bg-rose-500/15 border-rose-500/35 text-rose-200"
                          : "bg-purple-500/15 border-purple-500/35 text-purple-200"
                      }`}
                    >
                      <CalendarOff size={13} />
                      <span>
                        <strong>
                          {blk.scope === "studio" ? "Studio" : blk.artistName || "Artist"}:
                        </strong>{" "}
                        {blk.approvalStatus === "pending" ? "Pending · " : ""}
                        {blk.title}
                        {blk.notes ? ` (${blk.notes})` : ""}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${blk.title}`}
                        onClick={() => void onDeleteBlock(blk.id)}
                        className="opacity-70 hover:opacity-100 cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </span>
                ))}
              </div>
                <button
                  type="button"
                  onClick={() => onOpenBlockModal({ date: scheduleDate })}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-sans uppercase tracking-wider text-white/75 hover:text-white cursor-pointer"
                >
                  {isArtist ? "+ Apply Leave" : "+ Add Off / Holiday"}
                </button>
            </div>
          )}

          {/* Closed / Blocked Day Notice */}
          {scheduleClosedNotice && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex items-center gap-3 text-xs text-amber-200">
              <AlertTriangle size={16} className="text-amber-400 shrink-0" />
              <span>
                <strong className="text-amber-300 font-semibold">Online Booking Paused:</strong>{" "}
                {scheduleClosedNotice} Existing or manual front-desk reservations for this day are still visible below.
              </span>
            </div>
          )}

          {/* Unassigned Online Requests Needing Studio Time Assignment */}
          {dayScheduleData.unassignedRequests.length > 0 && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.05] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-amber-500/20">
                <div className="flex items-center gap-2 text-amber-300 font-mono text-xs uppercase tracking-wider font-bold">
                  <Clock size={15} />
                  <span>
                    Waiting for a Time ({dayScheduleData.unassignedRequests.length})
                  </span>
                </div>
                <span className="text-[11px] text-amber-200/70">
                  Pick a start time and duration to confirm and notify the client.
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {dayScheduleData.unassignedRequests.map((b) => {
                  const waLink = buildBookingWhatsAppLink(b);
                  return (
                    <div
                      key={b._id}
                      className="bg-black/65 border border-white/10 rounded-xl p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-serif text-lg text-white truncate">
                              {b.clientName}
                            </span>
                            {b.bookingRef && (
                              <span className="font-mono text-[10px] text-white/50 bg-white/5 px-2 py-0.5 rounded border border-white/10">
                                {b.bookingRef}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-amber-300 mt-1">
                            {formatTimeSlotDisplay(b.requestedTimeSlot)}
                          </div>
                          <div className="text-xs text-white/55 mt-0.5">
                            {b.preferredArtist || "Any Resident"}
                            {b.placement ? ` • ${b.placement}` : ""}
                            {b.size && b.size !== "Consult in Studio" ? ` • ${b.size}` : ""}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                        {!isArtist && (
                          <button
                            type="button"
                            onClick={() => onRequestConfirm(b)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <CheckCircle2 size={12} />
                            <span>Assign Time &amp; Confirm</span>
                          </button>
                        )}
                        {waLink && (
                          <a
                            href={waLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/75 border border-white/15 text-[11px] uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <MessageSquare size={12} />
                            <span>WhatsApp</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditBooking(b)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/75 hover:text-white border border-white/10 text-[11px] uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer ml-auto"
                        >
                          <Edit3 size={12} />
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Clean Chronological Daily Timeline */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <CalendarDays size={16} className="text-emerald-400" />
                <h2 className="font-sans text-xs uppercase tracking-widest font-bold text-white">
                  Scheduled Appointments ({dayScheduleData.scheduledSessions.length})
                </h2>
              </div>

              <button
                type="button"
                onClick={() => onOpenManualBooking({ date: scheduleDate })}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white/5 hover:bg-emerald-500 hover:text-black text-white/85 border border-white/15 hover:border-emerald-400 text-[11px] font-sans uppercase tracking-wider font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={14} />
                <span>Add Booking for This Day</span>
              </button>
            </div>

            {dayScheduleData.scheduledSessions.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center mx-auto text-white/35">
                  <CalendarCheck size={20} />
                </div>
                <div className="space-y-1">
                  <p className="font-serif text-xl text-white">
                    {dayScheduleData.unassignedRequests.length > 0
                      ? "No times assigned yet"
                      : "Wide open day"}
                  </p>
                  <p className="text-xs text-white/45 max-w-md mx-auto">
                    {dayScheduleData.unassignedRequests.length > 0
                      ? "Use Assign Time & Confirm above to schedule the pending request(s) onto this day's timeline."
                      : `No appointments are scheduled for ${formatDateLabel(scheduleDate, {
                          weekday: "long",
                          month: "short",
                          day: "numeric",
                        })} yet.`}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {dayScheduleData.scheduledSessions.map((b) => {
                  const isPending = b.status === "pending" || !b.status;
                  const isHold = b.status === "hold";
                  const isConfirmed = b.status === "confirmed";
                  const isCompleted = b.status === "completed";
                  const isWalkInLive = (b.requestedTimeSlot || "")
                    .toLowerCase()
                    .includes("walk-in");
                  const parsedRange = parseSlotRangeMinutes(b.requestedTimeSlot || "");
                  const durationMins =
                    parsedRange && parsedRange.endMinutes > parsedRange.startMinutes
                      ? parsedRange.endMinutes - parsedRange.startMinutes
                      : null;
                  const waLink = buildBookingWhatsAppLink(b);

                  // Check if this active booking overlaps another booking for the SAME artist
                  const overlapCheck =
                    !isCompleted && isSpecificArtistPreference(b.preferredArtist)
                      ? detectSlotConflicts({
                          bookings: dayScheduleData.scheduledSessions,
                          date: scheduleDate,
                          slotLabel: b.requestedTimeSlot || "",
                          preferredArtist: b.preferredArtist,
                          excludeBookingId: b._id,
                        })
                      : null;
                  const hasArtistOverlap = Boolean(
                    overlapCheck && overlapCheck.artistConflicts.length > 0
                  );

                  return (
                    <div
                      key={b._id}
                      className={`rounded-2xl border p-4 sm:p-5 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                        hasArtistOverlap
                          ? "bg-amber-500/[0.05] border-amber-500/35"
                          : "bg-black/60 border-white/10 hover:border-white/20"
                      }`}
                    >
                      {/* Left: Time Column + Client Info */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0 flex-1">
                        {/* Time Badge */}
                        <div className="sm:w-48 shrink-0 space-y-1">
                          <div className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-white">
                            {isWalkInLive ? (
                              <Footprints size={14} className="text-sky-400 shrink-0" />
                            ) : (
                              <Clock size={14} className="text-emerald-400 shrink-0" />
                            )}
                            <span>
                              {isWalkInLive ? "Walk-in (Live)" : b.requestedTimeSlot}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {durationMins !== null && (
                              <span className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[10px] font-mono text-white/60">
                                {formatDurationLabel(durationMins)}
                              </span>
                            )}
                            {hasArtistOverlap && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/35 text-[10px] font-mono text-amber-300 inline-flex items-center gap-1">
                                <AlertTriangle size={10} />
                                <span>Overlaps</span>
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Divider on desktop */}
                        <div className="hidden sm:block w-px self-stretch bg-white/10" />

                        {/* Client + Artist Details */}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-serif text-lg sm:text-xl text-white truncate">
                              {b.clientName}
                            </span>
                            {b.bookingRef && (
                              <span className="font-mono text-[10px] text-white/50 bg-white/5 px-2 py-0.5 rounded border border-white/10">
                                {b.bookingRef}
                              </span>
                            )}
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                                isPending
                                  ? "bg-amber-400/15 text-amber-300 border-amber-400/30"
                                  : isHold
                                  ? "bg-[#C5A059]/20 text-[#F3DA9A] border-[#C5A059]/45"
                                  : isConfirmed
                                  ? "bg-emerald-400/15 text-emerald-300 border-emerald-400/30"
                                  : "bg-white/10 text-white/75 border-white/20"
                              }`}
                            >
                              {isHold ? "Hold (Deposit)" : b.status || "pending"}
                            </span>
                          </div>

                          <div className="text-xs text-white/55 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="inline-flex items-center gap-1 text-white/85 font-medium">
                              <User size={12} className="text-emerald-400" />
                              {b.preferredArtist || "Any Resident Artist"}
                            </span>
                            {b.placement && <span>• {b.placement}</span>}
                            {b.size && b.size !== "Consult in Studio" && (
                              <span>• {b.size}</span>
                            )}
                          </div>

                          {((b.depositAmount || 0) > 0 ||
                            (b.finalPayment || 0) > 0 ||
                            (b.tipAmount || 0) > 0) && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] font-mono">
                              {(b.depositAmount || 0) > 0 && (
                                <span className="px-2 py-0.5 rounded-md bg-[#C5A059]/15 border border-[#C5A059]/30 text-[#F3DA9A]">
                                  Dep: {formatNpr(b.depositAmount)}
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
                              {b.paymentMethod && (
                                <span className="text-white/45">
                                  • {getPaymentMethodLabel(b.paymentMethod)}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right: Quick Inline Actions */}
                      <div className="flex flex-wrap items-center gap-2 pt-3 lg:pt-0 border-t lg:border-t-0 border-white/10 shrink-0">
                        {!isArtist && (isPending || isHold) && (
                          <button
                            type="button"
                            disabled={isUpdatingBooking === b._id}
                            onClick={() => onRequestConfirm(b)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            {isUpdatingBooking === b._id ? (
                              <RefreshCw size={12} className="animate-spin" />
                            ) : (
                              <CheckCircle2 size={12} />
                            )}
                            <span>{isHold ? "Confirm Deposit" : "Confirm"}</span>
                          </button>
                        )}

                        {!isArtist && isConfirmed && (
                          <button
                            type="button"
                            disabled={isUpdatingBooking === b._id}
                            onClick={() => onCompleteSession(b)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Banknote size={12} />
                            <span>Complete &amp; Pay</span>
                          </button>
                        )}

                        {waLink && (
                          <a
                            href={waLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-[11px] uppercase tracking-wider font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border ${
                              isConfirmed
                                ? "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30"
                                : "bg-white/5 hover:bg-white/10 text-white/75 border-white/15"
                            }`}
                          >
                            <MessageSquare size={12} />
                            <span>WhatsApp</span>
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => onEditBooking(b)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/75 hover:text-white border border-white/10 text-[11px] uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Edit3 size={12} />
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cancelled on this date (quiet context) */}
          {dayScheduleData.dayCancelled.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3 text-xs text-white/45 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2">
                <XCircle size={14} className="text-rose-400/70" />
                <span>
                  {dayScheduleData.dayCancelled.length} cancelled booking
                  {dayScheduleData.dayCancelled.length > 1 ? "s" : ""} on {scheduleDate}.
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setViewMode("list");
                  updateStatusFilter("cancelled");
                }}
                className="text-white/70 hover:text-white underline underline-offset-4 cursor-pointer"
              >
                View in List
              </button>
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* VIEW 2: FILTERABLE LIST VIEW WITH PAGINATION                     */}
      {/* ================================================================ */}
      {viewMode === "list" && (
        <div className="flex flex-col gap-6">
          {/* Status Filter Tabs (SVG Icons — Zero Emojis) */}
          <div className="flex flex-wrap gap-2 pb-3 border-b border-white/10 font-sans">
            {(
              [
                { id: "all", label: "All Active", count: counts.all, icon: CalendarCheck, iconColor: "text-white/70" },
                { id: "pending", label: "Pending Review", count: counts.pending, icon: Clock, iconColor: "text-amber-400" },
                { id: "hold", label: "Holds (Deposit)", count: counts.hold, icon: PauseCircle, iconColor: "text-[#C5A059]" },
                { id: "confirmed", label: "Confirmed", count: counts.confirmed, icon: CheckCircle2, iconColor: "text-emerald-400" },
                { id: "completed", label: "Completed", count: counts.completed, icon: Check, iconColor: "text-white/60" },
                { id: "cancelled", label: "Cancelled", count: counts.cancelled, icon: XCircle, iconColor: "text-rose-400" },
                { id: "archived", label: "Archived", count: counts.archived, icon: Archive, iconColor: "text-[#C5A059]" },
              ] as const
            ).map((f) => {
              const Icon = f.icon;
              const isSelected = statusFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  data-testid={`booking-filter-${f.id}`}
                  onClick={() => updateStatusFilter(f.id)}
                  className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-medium tracking-wider uppercase transition-all cursor-pointer flex items-center gap-2 ${
                    isSelected
                      ? f.id === "archived"
                        ? "bg-[#C5A059] text-black font-bold shadow-md shadow-[#C5A059]/20"
                        : "bg-white text-black font-bold shadow-md"
                      : f.id === "archived"
                      ? "bg-[#C5A059]/10 text-[#C5A059] hover:bg-[#C5A059]/20 border border-[#C5A059]/20"
                      : "bg-white/5 text-white/65 hover:text-white hover:bg-white/10 border border-white/5"
                  }`}
                >
                  <Icon
                    size={14}
                    className={isSelected ? "text-black" : f.iconColor}
                  />
                  <span>{f.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] ${
                      isSelected
                        ? "bg-black/20 text-black font-extrabold"
                        : "bg-white/10 text-white/65"
                    }`}
                  >
                    {f.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Single-Row Search, Date Scope, Walk-Ins & Artist Toolbar */}
          <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-3.5 flex flex-col gap-3">
            <div className="flex flex-col xl:flex-row xl:items-center gap-2.5">
              {/* Instant Search Input */}
              <div className="relative flex-1 min-w-[200px]">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/35 pointer-events-none"
                />
                <input
                  type="text"
                  aria-label="Search bookings"
                  placeholder="Search client, ref (AH-...), phone, email..."
                  value={searchQuery}
                  onChange={(e) => updateSearchQuery(e.target.value)}
                  className="w-full min-h-[42px] bg-black/60 border border-white/15 focus:border-white/40 rounded-xl pl-10 pr-9 py-2 text-xs text-white placeholder:text-white/30 focus:outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => updateSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/40 hover:text-white p-1 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Single-Row Segmented Date Scope Control */}
              <div
                role="group"
                aria-label="Date scope filter"
                className="inline-flex items-center p-1 rounded-xl bg-black/60 border border-white/10 shrink-0 self-start xl:self-auto overflow-x-auto max-w-full"
              >
                {(
                  [
                    { id: "upcoming", label: "Upcoming" },
                    { id: "today", label: "Today" },
                    { id: "past", label: "Past" },
                    { id: "all", label: "All Dates" },
                  ] as const
                ).map((scope) => (
                  <button
                    key={scope.id}
                    type="button"
                    onClick={() => updateDateScope(scope.id)}
                    className={`min-h-[34px] px-3 py-1.5 rounded-lg text-[11px] font-sans uppercase tracking-wider whitespace-nowrap transition-colors cursor-pointer ${
                      dateScope === scope.id
                        ? "bg-white/20 text-white font-semibold shadow-sm"
                        : "text-white/50 hover:text-white"
                    }`}
                  >
                    {scope.label}
                  </button>
                ))}
              </div>

              {/* Compact Walk-Ins Quick Toggle */}
              <button
                type="button"
                aria-pressed={walkInsOnly}
                onClick={toggleWalkInsOnly}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-[11px] font-sans uppercase tracking-wider whitespace-nowrap transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 border shrink-0 self-start xl:self-auto ${
                  walkInsOnly
                    ? "bg-blue-500/20 text-blue-200 border-blue-400/40 font-semibold shadow-sm"
                    : "bg-black/60 text-white/60 border-white/15 hover:text-white hover:border-white/30"
                }`}
              >
                <Footprints size={13} className={walkInsOnly ? "text-blue-300" : "text-white/45"} />
                <span>Walk-Ins</span>
              </button>

              {/* Artist Filter (Admin / Manager only) */}
              {!isArtist && (
                <div className="w-full xl:w-48 shrink-0">
                  <CustomSelect
                    compact
                    ariaLabel="Filter bookings by artist"
                    options={artistFilterOptions}
                    value={artistFilter}
                    onChange={updateArtistFilter}
                    placeholder="All Artists"
                  />
                </div>
              )}
            </div>

            {hasSecondaryFilters && (
              <div className="flex items-center justify-between pt-2.5 border-t border-white/10 text-[11px] font-mono text-white/50">
                <span>
                  {filteredBookings.length} matching booking{filteredBookings.length === 1 ? "" : "s"}
                  {walkInsOnly ? " • Walk-Ins only" : ""}
                </span>
                <button
                  type="button"
                  onClick={clearSecondaryFilters}
                  className="text-emerald-400 hover:text-emerald-300 underline underline-offset-4 cursor-pointer"
                >
                  Clear Filters
                </button>
              </div>
            )}
          </div>

          {/* Overdue Wrap-Up Safety Banner (Past Pending/Confirmed sessions hidden by default Upcoming scope) */}
          {!isHistoryStatusTab(statusFilter) &&
            dateScope !== "past" &&
            overdueOpenCount > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/25 rounded-2xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs font-sans text-amber-100">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle size={15} className="text-amber-400 shrink-0" />
                  <span>
                    <strong className="text-amber-300 font-semibold">
                      {overdueOpenCount} past open {overdueOpenCount === 1 ? "session" : "sessions"}
                    </strong>{" "}
                    still need wrap-up (Mark Completed or Cancel).
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => updateDateScope("past")}
                  className="min-h-[34px] px-3.5 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 border border-amber-400/30 text-[11px] uppercase tracking-wider font-semibold cursor-pointer transition-colors"
                >
                  Review Past ({overdueOpenCount})
                </button>
              </div>
            )}

          {/* Archived Explainer Banner */}
          {statusFilter === "archived" && (
            <div className="bg-[#C5A059]/10 border border-[#C5A059]/20 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs font-sans text-white/80">
              <div className="flex items-center gap-2.5">
                <Archive size={16} className="text-[#C5A059] shrink-0" />
                <span>
                  Archived bookings are stored for studio records but hidden from active booking views and release appointment slots. You can restore them anytime or delete them permanently.
                </span>
              </div>
              <span className="text-[10px] text-[#C5A059] uppercase tracking-wider font-mono font-semibold shrink-0">
                {counts.archived} Archived Records
              </span>
            </div>
          )}

          {/* Bookings Cards */}
          <div ref={listTopRef} className="flex flex-col gap-6 scroll-mt-24">
            {paginatedBookings.map((b) => {
              const isArchived = b.isArchived === true;
              const isPending = (b.status === "pending" || !b.status) && !isArchived;
              const isHold = b.status === "hold" && !isArchived;
              const isConfirmed = b.status === "confirmed" && !isArchived;
              const isCompleted = b.status === "completed" && !isArchived;
              const isCancelled = b.status === "cancelled" && !isArchived;

              const waLink = buildBookingWhatsAppLink(b);

              return (
                <div
                  key={b._id}
                  data-testid={`booking-card-${b._id}`}
                  data-booking-client={b.clientName}
                  className={`border p-6 md:p-8 rounded-3xl flex flex-col gap-6 transition-colors ${
                    isArchived
                      ? "bg-[#0d0d0d]/90 border-[#C5A059]/30 hover:border-[#C5A059]/50"
                      : "bg-white/[0.03] border-white/10 hover:border-white/20"
                  }`}
                >
                  {/* Card Header: Name, Ref, Source & Status Badges */}
                  <div className="flex flex-wrap justify-between items-start gap-4">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-serif text-2xl md:text-3xl font-light text-white">
                          {b.clientName}
                        </span>
                        {b.bookingRef && (
                          <span className="font-mono text-xs text-white/55 bg-black/60 px-3 py-1 rounded-full border border-white/10">
                            {b.bookingRef}
                          </span>
                        )}
                        {/* Source Channel Badge (Lucide Icons) */}
                        {b.bookingSource === "walk-in" ? (
                          <span className="px-2.5 py-0.5 rounded-full font-sans text-[10px] font-bold tracking-wider uppercase bg-blue-500/20 text-blue-300 border border-blue-500/30 inline-flex items-center gap-1.5">
                            <Footprints size={11} />
                            <span>Walk-in</span>
                          </span>
                        ) : b.bookingSource === "phone" ? (
                          <span className="px-2.5 py-0.5 rounded-full font-sans text-[10px] font-bold tracking-wider uppercase bg-purple-500/20 text-purple-300 border border-purple-500/30 inline-flex items-center gap-1.5">
                            <Phone size={11} />
                            <span>Phone Call</span>
                          </span>
                        ) : b.bookingSource === "dm" ? (
                          <span className="px-2.5 py-0.5 rounded-full font-sans text-[10px] font-bold tracking-wider uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 inline-flex items-center gap-1.5">
                            <MessageSquare size={11} />
                            <span>WhatsApp / DM</span>
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full font-sans text-[10px] font-medium tracking-wider uppercase bg-white/5 text-white/55 border border-white/10 inline-flex items-center gap-1.5">
                            <Globe size={11} />
                            <span>Online</span>
                          </span>
                        )}
                        {/* Referred By Staff Badge */}
                        {(b.referredByName || b.referredByEmail) && (
                          <span
                            data-testid="referred-by-badge"
                            className="px-2.5 py-0.5 rounded-full font-sans text-[10px] font-bold tracking-wider uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30 inline-flex items-center gap-1.5"
                          >
                            <Tag size={11} />
                            <span>Ref: {b.referredByName || b.referredByEmail}</span>
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-white/40 font-sans">
                        Submitted on{" "}
                        {b.submittedAt
                          ? new Date(b.submittedAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "Recent"}
                        {b.isArchived && b.archivedAt && (
                          <span className="text-[#C5A059] ml-2 font-medium">
                            • Archived on{" "}
                            {new Date(b.archivedAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {isArchived ? (
                        <span className="px-3.5 py-1.5 rounded-full font-sans text-[10px] font-bold tracking-widest uppercase flex items-center gap-1.5 bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/30">
                          <Archive size={12} />
                          <span>Archived</span>
                        </span>
                      ) : (
                        <span
                          className={`px-3.5 py-1.5 rounded-full font-sans text-[10px] font-bold tracking-widest uppercase flex items-center gap-1.5 ${
                            isPending
                              ? "bg-amber-400/20 text-amber-300 border border-amber-400/30"
                              : isHold
                              ? "bg-[#C5A059]/20 text-[#F3DA9A] border border-[#C5A059]/40"
                              : isConfirmed
                              ? "bg-emerald-400/20 text-emerald-300 border border-emerald-400/30"
                              : isCompleted
                              ? "bg-white/10 text-white/80 border border-white/20"
                              : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                          }`}
                        >
                          {isPending && (
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                          )}
                          {isHold && <PauseCircle size={12} />}
                          {isConfirmed && (
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          )}
                          <span>{isHold ? "Hold • Awaiting Deposit" : b.status || "pending"}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Session Information Grid */}
                  <div className="bg-black/60 border border-white/10 rounded-2xl p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-sans">
                    <div>
                      <span className="text-white/40 block text-[9px] uppercase tracking-widest mb-1">
                        Session Date
                      </span>
                      <span className="text-white font-medium text-sm flex items-center gap-1.5">
                        <CalendarCheck size={14} className="text-emerald-400 shrink-0" />
                        <span>{b.requestedDate}</span>
                      </span>
                      {formatBsShort(b.requestedDate) && (
                        <span className="text-[10px] font-mono text-[#C5A059]/80 block mt-0.5">
                          {formatBsShort(b.requestedDate)}
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-white/40 block text-[9px] uppercase tracking-widest mb-1">
                        {isUnassignedTimeSlot(b.requestedTimeSlot) ? "Time Preference" : "Time Slot"}
                      </span>
                      <span
                        className={`font-medium text-sm flex items-center gap-1.5 ${
                          isUnassignedTimeSlot(b.requestedTimeSlot)
                            ? "text-amber-300"
                            : "text-white"
                        }`}
                      >
                        <Clock
                          size={14}
                          className={
                            isUnassignedTimeSlot(b.requestedTimeSlot)
                              ? "text-amber-400 shrink-0"
                              : "text-white/60 shrink-0"
                          }
                        />
                        <span>{formatTimeSlotDisplay(b.requestedTimeSlot)}</span>
                      </span>
                    </div>
                    <div>
                      <span className="text-white/40 block text-[9px] uppercase tracking-widest mb-1">
                        Resident Artist
                      </span>
                      <span className="text-white font-medium text-sm">
                        {b.preferredArtist || "Any Resident Artist"}
                      </span>
                    </div>
                    <div>
                      <span className="text-white/40 block text-[9px] uppercase tracking-widest mb-1">
                        Placement / Size
                      </span>
                      <span className="text-white font-medium text-sm">
                        {b.placement || "Custom Placement"}
                        {b.size && b.size !== "Consult in Studio" && b.size !== "Custom"
                          ? ` • ${b.size}`
                          : ""}
                      </span>
                    </div>

                    {/* Payment & Settlement Summary (if any amount logged) */}
                    {((b.depositAmount || 0) > 0 ||
                      (b.finalPayment || 0) > 0 ||
                      (b.tipAmount || 0) > 0) && (
                      <div className="col-span-full pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                          <Banknote size={13} className="text-emerald-400 shrink-0" />
                          {(b.depositAmount || 0) > 0 && (
                            <span className="px-2.5 py-0.5 rounded-md bg-[#C5A059]/15 border border-[#C5A059]/30 text-[#F3DA9A]">
                              Deposit: {formatNpr(b.depositAmount)}
                              {b.depositStatus === "forfeited"
                                ? " (Forfeited)"
                                : b.depositStatus === "refunded"
                                ? " (Refunded)"
                                : ""}
                            </span>
                          )}
                          {(b.finalPayment || 0) > 0 && (
                            <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold">
                              Final: {formatNpr(b.finalPayment)}
                            </span>
                          )}
                          {(b.tipAmount || 0) > 0 && (
                            <span className="px-2.5 py-0.5 rounded-md bg-white/10 border border-white/15 text-white/85">
                              Tip: {formatNpr(b.tipAmount)}
                            </span>
                          )}
                        </div>
                        {b.paymentMethod && (
                          <span className="text-[10px] uppercase font-mono tracking-wider text-white/55 bg-white/5 px-2 py-0.5 rounded border border-white/10">
                            {getPaymentMethodLabel(b.paymentMethod)}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Referral Attribution Highlight */}
                    {(b.referredByName || b.referredByEmail) && (
                      <div className="col-span-full pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-white/45 text-[11px] font-mono flex items-center gap-1.5">
                          <Tag size={12} className="text-amber-400 shrink-0" />
                          <span>Attributed Staff Referrer:</span>
                          <strong className="text-amber-300 font-semibold">
                            {b.referredByName || "Staff"}
                          </strong>
                          {b.referredByEmail && (
                            <span className="text-white/40">({b.referredByEmail})</span>
                          )}
                        </span>
                        <span className="text-[10px] uppercase font-mono tracking-wider text-amber-400/80 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                          Commission Active
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Contact Details & 1-Click WhatsApp Confirmation */}
                  <div className="flex flex-wrap items-center justify-between gap-4 text-xs font-sans text-white/75">
                    <div className="flex flex-wrap gap-4 items-center">
                      {b.clientEmail ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Mail size={13} className="text-white/45" />
                          <span>{b.clientEmail}</span>
                        </span>
                      ) : (
                        <span className="text-white/30 italic">No email on file</span>
                      )}
                      {b.clientPhone ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Phone size={13} className="text-white/45" />
                          <span>{b.clientPhone}</span>
                        </span>
                      ) : (
                        <span className="text-white/30 italic">No phone on file</span>
                      )}
                    </div>

                    {waLink && (
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`min-h-[38px] px-4 py-2 rounded-xl font-sans text-[11px] tracking-wider uppercase font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer border ${
                          isConfirmed
                            ? "bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border-emerald-500/40 shadow-sm"
                            : "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                        }`}
                      >
                        {isConfirmed ? <Send size={13} /> : <MessageSquare size={13} />}
                        <span>
                          {isConfirmed ? "Send Confirmation on WhatsApp" : "WhatsApp Client"}
                        </span>
                      </a>
                    )}
                  </div>

                  {/* Concept & Reference Photo */}
                  {b.concept && (
                    <div className="flex flex-col gap-2">
                      <span className="text-[10px] uppercase tracking-widest text-white/40 font-sans">
                        Tattoo Concept & Idea
                      </span>
                      <p className="text-white/80 font-sans text-xs bg-black/40 p-4 rounded-xl border border-white/5 font-light leading-relaxed">
                        &ldquo;{b.concept}&rdquo;
                      </p>
                    </div>
                  )}

                  {/* Health / Skin Notes */}
                  {b.healthNotes && (
                    <div className="flex flex-col gap-2">
                      <span className="text-[10px] uppercase tracking-widest text-amber-400/80 font-sans flex items-center gap-1.5">
                        <AlertCircle size={12} /> Client Health & Skin Notes
                      </span>
                      <p className="text-amber-200/90 font-sans text-xs bg-amber-500/10 p-4 rounded-xl border border-amber-500/20 font-light leading-relaxed">
                        {b.healthNotes}
                      </p>
                    </div>
                  )}

                  {/* Internal Admin Notes (if present) */}
                  {b.adminNotes && (
                    <div className="text-xs text-white/60 bg-white/[0.03] px-4 py-2.5 rounded-xl border border-white/10">
                      <span className="text-[10px] uppercase tracking-widest text-white/40 font-mono mr-2">
                        Studio Notes:
                      </span>
                      <span>{b.adminNotes}</span>
                    </div>
                  )}

                  {/* Reference Image Thumbnail */}
                  {(b.reference_image_url || b.referenceImage) && (
                    <div className="flex items-center gap-3">
                      <span className="text-[10px] uppercase tracking-widest text-white/40 font-sans">
                        Client Reference Photo:
                      </span>
                      <button
                        type="button"
                        aria-label="Inspect client reference photo"
                        onClick={() =>
                          onExpandImage(imageUrl(b.reference_image_url || b.referenceImage, 1200))
                        }
                        className="relative w-14 h-14 rounded-xl overflow-hidden border border-white/20 cursor-pointer hover:border-white/50 transition-colors"
                      >
                        <Image
                          src={imageUrl(b.reference_image_url || b.referenceImage, 200)}
                          alt="Client reference"
                          fill
                          className="object-cover"
                        />
                      </button>
                    </div>
                  )}

                  {/* Action Buttons Toolbar */}
                  <div className="flex flex-wrap justify-between items-center gap-3 pt-4 border-t border-white/10 font-sans text-xs">
                    {isArchived ? (
                      <div className="flex flex-wrap justify-between items-center w-full gap-3">
                        <div className="flex items-center gap-2">
                          {!isArtist && (
                            <button
                              type="button"
                              onClick={() => onRestoreBooking(b._id)}
                              className="min-h-[40px] bg-emerald-500 hover:bg-emerald-400 text-black px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 shadow-md shadow-emerald-500/20"
                              data-testid={`restore-booking-${b._id}`}
                            >
                              <RotateCcw size={14} />
                              <span>Restore (Redo)</span>
                            </button>
                          )}
                          <span className="text-[11px] text-white/40 font-sans hidden sm:inline">
                            Status was:{" "}
                            <strong className="text-white/70 uppercase">
                              {b.status || "pending"}
                            </strong>
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onPreviewBooking(b)}
                            className="min-h-[40px] bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/15 px-3.5 py-2 rounded-xl text-xs font-medium tracking-wider uppercase transition-colors cursor-pointer flex items-center gap-1.5"
                            title="Inspect client notification preview"
                          >
                            <Sparkles size={13} className="text-amber-400" />
                            <span>Payload</span>
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => onDeleteBooking(b._id)}
                              className="min-h-[40px] bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 px-3.5 py-2 rounded-xl text-xs font-medium tracking-wider uppercase transition-colors cursor-pointer flex items-center gap-1.5"
                              title="Permanently delete booking from database"
                              data-testid={`delete-archived-booking-${b._id}`}
                            >
                              <Trash2 size={13} />
                              <span>Delete Permanently</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap justify-between items-center w-full gap-3">
                        {isArtist ? (
                          /* Resident Artist Controls: Informative status badge + Edit Details only */
                          <div className="flex flex-wrap items-center gap-3">
                            {isPending && (
                              <span className="text-xs font-medium text-amber-300 bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-xl flex items-center gap-1.5 font-mono">
                                <Clock size={13} className="text-amber-400" />
                                <span>Awaiting Admin Approval</span>
                              </span>
                            )}
                            {isHold && (
                              <span className="text-xs font-medium text-[#F3DA9A] bg-[#C5A059]/15 border border-[#C5A059]/30 px-3 py-1.5 rounded-xl flex items-center gap-1.5 font-mono">
                                <PauseCircle size={13} className="text-[#C5A059]" />
                                <span>Hold — Awaiting Deposit</span>
                              </span>
                            )}
                            {isConfirmed && (
                              <span className="text-xs font-medium text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-xl flex items-center gap-1.5 font-mono">
                                <CheckCircle2 size={13} className="text-emerald-400" />
                                <span>Confirmed by Studio</span>
                              </span>
                            )}
                            {isCompleted && (
                              <span className="text-xs font-medium text-white/70 bg-white/5 border border-white/10 px-3 py-1.5 rounded-xl flex items-center gap-1.5 font-mono">
                                <CheckCircle2 size={13} className="text-white/50" />
                                <span>Session Finished</span>
                              </span>
                            )}
                            {isCancelled && (
                              <span className="text-xs font-medium text-rose-300 bg-rose-500/10 border border-rose-500/20 px-3 py-1.5 rounded-xl flex items-center gap-1.5 font-mono">
                                <X size={13} className="text-rose-400" />
                                <span>Cancelled</span>
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() => onEditBooking(b)}
                              className="min-h-[40px] bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
                              title="Edit client details, session date/time, or tattoo specifications"
                              data-testid={`artist-edit-booking-${b._id}`}
                            >
                              <Edit3 size={13} />
                              <span>Edit Details</span>
                            </button>
                          </div>
                        ) : (
                          /* Admin / Manager Controls */
                          <div className="flex flex-wrap items-center gap-2">
                            {(isPending || isHold) && (
                              <>
                                <button
                                  type="button"
                                  disabled={isUpdatingBooking === b._id}
                                  onClick={() => onRequestConfirm(b)}
                                  className="min-h-[40px] bg-emerald-500 hover:bg-emerald-400 text-black px-5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5 shadow-md"
                                >
                                  {isUpdatingBooking === b._id ? (
                                    <RefreshCw size={13} className="animate-spin" />
                                  ) : (
                                    <CheckCircle2 size={14} />
                                  )}
                                  <span>
                                    {isHold
                                      ? "Confirm Deposit & Lock"
                                      : isUnassignedTimeSlot(b.requestedTimeSlot)
                                      ? "Assign Time & Confirm"
                                      : "Approve & Confirm"}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isUpdatingBooking === b._id}
                                  onClick={() => onUpdateStatus(b._id, "cancelled")}
                                  className="min-h-[40px] text-red-400/80 hover:text-red-300 px-4 py-2 rounded-xl text-xs uppercase tracking-wider transition-colors cursor-pointer"
                                >
                                  {isHold ? "Release Hold" : "Decline"}
                                </button>
                              </>
                            )}

                            {isConfirmed && (
                              <>
                                <button
                                  type="button"
                                  disabled={isUpdatingBooking === b._id}
                                  onClick={() => onCompleteSession(b)}
                                  className="min-h-[40px] bg-emerald-500 hover:bg-emerald-400 text-black px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5 shadow-md"
                                >
                                  <Banknote size={14} />
                                  <span>Complete &amp; Pay</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isUpdatingBooking === b._id}
                                  onClick={() => onUpdateStatus(b._id, "cancelled")}
                                  className="min-h-[40px] text-red-400/80 hover:text-red-300 px-3 py-2 text-xs uppercase tracking-wider transition-colors cursor-pointer"
                                >
                                  Cancel Session
                                </button>
                              </>
                            )}

                            {isCompleted && (
                              <span className="text-[11px] text-white/40 uppercase tracking-widest font-mono flex items-center gap-1.5">
                                <CheckCircle2 size={13} className="text-white/60" /> Session Finished
                              </span>
                            )}

                            {isCancelled && (
                              <button
                                type="button"
                                onClick={() => onUpdateStatus(b._id, "pending")}
                                className="min-h-[40px] text-white/60 hover:text-white px-3 py-2 text-xs uppercase tracking-wider cursor-pointer"
                              >
                                Reopen as Pending
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onEditBooking(b)}
                              className="min-h-[40px] bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/15 px-3.5 py-2 rounded-xl text-xs font-medium tracking-wider uppercase transition-colors cursor-pointer flex items-center gap-1.5"
                              title="Edit client details, session date/time, assigned artist, or tattoo specifications"
                              data-testid={`admin-edit-booking-${b._id}`}
                            >
                              <Edit3 size={13} />
                              <span>Edit Details</span>
                            </button>

                            {(isConfirmed || isHold) && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenManualBooking({
                                    date: shiftDateString(b.requestedDate || todayStr, 1),
                                    artist: b.preferredArtist,
                                    clientName: b.clientName,
                                    clientPhone: b.clientPhone,
                                    clientEmail: b.clientEmail,
                                    placement: b.placement,
                                    size: b.size,
                                    concept: b.concept,
                                    status: isHold ? "hold" : "confirmed",
                                  })
                                }
                                className="min-h-[40px] bg-[#C5A059]/10 hover:bg-[#C5A059]/20 text-[#F3DA9A] border border-[#C5A059]/30 px-3.5 py-2 rounded-xl text-xs font-medium tracking-wider uppercase transition-colors cursor-pointer flex items-center gap-1.5"
                                title="Book next consecutive day for multi-day sleeve"
                              >
                                <CopyPlus size={13} />
                                <span>+ Next Day</span>
                              </button>
                            )}
                          </div>
                        )}

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onPreviewBooking(b)}
                            className="min-h-[40px] bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/15 px-3.5 py-2 rounded-xl text-xs font-medium tracking-wider uppercase transition-colors cursor-pointer flex items-center gap-1.5"
                            title="Inspect formatted client email & WhatsApp message"
                          >
                            <Sparkles size={13} className="text-amber-400" />
                            <span>Preview Notification</span>
                          </button>

                          {!isArtist && (
                            <>
                              <button
                                type="button"
                                onClick={() => onArchiveBooking(b._id)}
                                className="min-h-[40px] bg-[#C5A059]/10 hover:bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/30 px-3 py-2 rounded-xl text-xs font-medium tracking-wider uppercase transition-colors cursor-pointer flex items-center gap-1.5"
                                title="Archive booking (frees up slot and moves to archives)"
                                data-testid={`archive-booking-${b._id}`}
                              >
                                <Archive size={13} />
                                <span>Archive</span>
                              </button>

                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteBooking(b._id)}
                                  className="min-h-[40px] min-w-[40px] flex items-center justify-center text-white/35 hover:text-red-400 p-2 transition-colors cursor-pointer rounded-lg hover:bg-red-500/10"
                                  title="Permanently delete booking record"
                                  data-testid={`delete-booking-${b._id}`}
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {filteredBookings.length === 0 && (
              <div className="text-center py-20 px-6 text-white/40 font-sans text-xs border border-dashed border-white/10 rounded-2xl flex flex-col gap-4 items-center">
                <CalendarCheck size={32} className="text-white/20" />
                <span className="uppercase tracking-widest">
                  {statusFilter === "archived"
                    ? "No bookings currently archived."
                    : searchQuery.trim()
                    ? `No results for "${searchQuery.trim()}" in this view.`
                    : hasSecondaryFilters
                    ? "No bookings match your active filters."
                    : statusFilter === "all" && dateScope === "upcoming"
                    ? "All caught up — no upcoming pending or confirmed sessions."
                    : "No bookings in this tab yet."}
                </span>

                {/* Cross-tab search discovery links */}
                {searchSuggestions.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {searchSuggestions.map((sug) => (
                      <button
                        key={`${sug.targetStatus}-${sug.targetDateScope}`}
                        type="button"
                        onClick={() => {
                          setStatusFilter(sug.targetStatus);
                          setDateScope(sug.targetDateScope);
                          setCurrentPage(1);
                        }}
                        className="min-h-[38px] px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[11px] uppercase tracking-wider font-semibold cursor-pointer transition-colors"
                      >
                        Found {sug.count} in {sug.label} → View
                      </button>
                    ))}
                  </div>
                )}

                {/* Quick link to Completed history when All Active queue is clean */}
                {!searchQuery.trim() &&
                  statusFilter === "all" &&
                  counts.completed > 0 && (
                    <button
                      type="button"
                      onClick={() => updateStatusFilter("completed")}
                      className="min-h-[38px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/75 hover:text-white border border-white/15 text-[11px] uppercase tracking-wider cursor-pointer transition-colors"
                    >
                      View Completed History ({counts.completed})
                    </button>
                  )}

                {hasSecondaryFilters && (
                  <button
                    type="button"
                    onClick={clearSecondaryFilters}
                    className="min-h-[38px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-[11px] uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    Reset Search &amp; Filters
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Footer Bar: Count, Per-Page Switcher & Compact Ellipsis Pagination */}
          <AdminPaginationBar
            totalItems={filteredBookings.length}
            currentPage={safePage}
            pageSize={pageSize}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
            singularLabel="booking"
            pluralLabel="bookings"
            ariaLabel="Bookings pagination"
            onPageChange={goToPage}
            onPageSizeChange={updatePageSize}
          />
        </div>
      )}
    </motion.div>
  );
}
