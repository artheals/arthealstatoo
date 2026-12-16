"use client";

import { useState, useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Trash2,
  Banknote,
  Wallet,
  Sparkles,
  Receipt,
  User,
  Percent,
  Edit3,
  CheckCircle2,
} from "lucide-react";
import type {
  Artist,
  Booking,
  SettlementEntry,
  SettlementEntryType,
} from "@/types/supabase";
import {
  buildSettlementCsv,
  computeMonthlySettlement,
  formatNpr,
  getPaymentMethodLabel,
  sanitizeNprAmount,
} from "@/lib/finance";
import { formatBsMonthSpan, formatBsShort } from "@/lib/nepali-date";
import {
  getDayOfWeekForDate,
  getStudioDateString,
  normalizeArtistKey,
} from "@/lib/slots";

interface StudioSettlementViewProps {
  bookings: Booking[];
  artists: Artist[];
  settlementEntries: SettlementEntry[];
  isArtist: boolean;
  currentArtistName?: string;
  onAddEntry: (entry: {
    entryMonth: string;
    artistName: string;
    entryType: SettlementEntryType;
    label: string;
    amount: number;
    entryDate: string;
    notes: string;
  }) => Promise<boolean>;
  onDeleteEntry: (id: string) => Promise<void>;
  onEditBooking: (booking: Booking) => void;
  onCompleteSession: (booking: Booking) => void;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export default function StudioSettlementView({
  bookings,
  artists,
  settlementEntries,
  isArtist,
  currentArtistName,
  onAddEntry,
  onDeleteEntry,
  onEditBooking,
  onCompleteSession,
}: StudioSettlementViewProps) {
  const todayStr = getStudioDateString(0);
  const [initY, initM] = todayStr.split("-").map(Number);

  const [viewYear, setViewYear] = useState<number>(initY);
  const [viewMonth, setViewMonth] = useState<number>(initM);
  const [selectedArtist, setSelectedArtist] = useState<string>(
    isArtist && currentArtistName ? currentArtistName : "all"
  );
  const [commissionRate, setCommissionRate] = useState<number>(50);
  const [tipArtistPercent, setTipArtistPercent] = useState<number>(100);

  // Quick Advance / Deduction entry form state
  const [entryType, setEntryType] = useState<SettlementEntryType>("advance");
  const [entryArtist, setEntryArtist] = useState<string>(artists[0]?.name || "");
  const [entryLabel, setEntryLabel] = useState<string>("");
  const [entryAmount, setEntryAmount] = useState<string>("");
  const [entryDate, setEntryDate] = useState<string>(todayStr);
  const [entryNotes, setEntryNotes] = useState<string>("");
  const [savingEntry, setSavingEntry] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const monthKey = `${viewYear}-${pad2(viewMonth)}`;
  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(viewYear, viewMonth - 1, 15)));
  const bsSpan = formatBsMonthSpan(viewYear, viewMonth);

  const artistNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of artists) {
      if (a.name?.trim()) map.set(normalizeArtistKey(a.name), a.name.trim());
    }
    for (const b of bookings) {
      const name = b.preferredArtist?.trim();
      if (
        name &&
        !name.toLowerCase().includes("any ") &&
        !map.has(normalizeArtistKey(name))
      ) {
        map.set(normalizeArtistKey(name), name);
      }
    }
    return Array.from(map.values());
  }, [artists, bookings]);

  const effectiveArtist = isArtist
    ? currentArtistName || "all"
    : selectedArtist;

  const monthBookings = useMemo(() => {
    const inMonth = bookings.filter(
      (b) => b.isArchived !== true && (b.requestedDate || "").startsWith(monthKey)
    );
    const filtered =
      effectiveArtist === "all"
        ? inMonth
        : inMonth.filter(
            (b) =>
              normalizeArtistKey(b.preferredArtist) ===
              normalizeArtistKey(effectiveArtist)
          );
    return [...filtered].sort((a, b) =>
      (a.requestedDate || "").localeCompare(b.requestedDate || "")
    );
  }, [bookings, monthKey, effectiveArtist]);

  const monthEntries = useMemo(() => {
    const inMonth = settlementEntries.filter((e) => e.entryMonth === monthKey);
    if (effectiveArtist === "all") return inMonth;
    const key = normalizeArtistKey(effectiveArtist);
    return inMonth.filter((e) => normalizeArtistKey(e.artistName) === key);
  }, [settlementEntries, monthKey, effectiveArtist]);

  const summary = useMemo(
    () =>
      computeMonthlySettlement({
        bookings: monthBookings,
        entries: monthEntries,
        commissionRate,
        tipArtistPercent,
      }),
    [monthBookings, monthEntries, commissionRate, tipArtistPercent]
  );

  const stepMonth = (delta: number) => {
    const next = new Date(Date.UTC(viewYear, viewMonth - 1 + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth() + 1);
  };

  const handleExportCsv = () => {
    const csv = buildSettlementCsv({
      monthLabel: bsSpan ? `${monthLabel} (${bsSpan})` : monthLabel,
      artistLabel: effectiveArtist === "all" ? "All Studio" : effectiveArtist,
      bookings: monthBookings,
      entries: monthEntries,
      summary,
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const slugArtist = (effectiveArtist === "all" ? "all-studio" : effectiveArtist)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    const link = document.createElement("a");
    link.href = url;
    link.download = `artheals-settlement-${monthKey}-${slugArtist}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleAddSettlementEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetArtist =
      effectiveArtist !== "all" ? effectiveArtist : entryArtist || artistNames[0] || "";
    const amt = sanitizeNprAmount(entryAmount);
    if (!targetArtist || !entryLabel.trim() || amt <= 0) return;

    setSavingEntry(true);
    try {
      const ok = await onAddEntry({
        entryMonth: monthKey,
        artistName: targetArtist,
        entryType,
        label: entryLabel.trim(),
        amount: amt,
        entryDate: entryDate || todayStr,
        notes: entryNotes.trim(),
      });
      if (ok) {
        setEntryLabel("");
        setEntryAmount("");
        setEntryNotes("");
      }
    } finally {
      setSavingEntry(false);
    }
  };

  const handleDeleteEntryClick = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteEntry(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6" data-testid="studio-settlement-view">
      {/* Top Bar: Month Stepper + Artist Selector + Excel Export */}
      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => stepMonth(-1)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewYear(initY);
                  setViewMonth(initM);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-sans uppercase tracking-wider font-semibold text-white/80 hover:text-white cursor-pointer"
              >
                This Month
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => stepMonth(1)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="flex flex-col">
              <h2 className="font-serif text-2xl sm:text-3xl text-white leading-tight">
                {monthLabel} <span className="italic text-[#C5A059]">Settlement</span>
              </h2>
              {bsSpan && (
                <span className="font-mono text-[11px] text-white/50 uppercase tracking-wider">
                  {bsSpan}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            data-testid="export-settlement-csv"
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-sans font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors cursor-pointer self-start lg:self-auto"
          >
            <Download size={14} />
            <span>Export Excel (.csv)</span>
          </button>
        </div>

        {/* Artist Filter Pills (Admin & Manager) */}
        {!isArtist && (
          <div className="flex items-center gap-2 pt-3 border-t border-white/10 overflow-x-auto no-scrollbar">
            <span className="text-[10px] font-mono uppercase tracking-widest text-white/40 shrink-0 mr-1 flex items-center gap-1.5">
              <User size={12} /> Ledger:
            </span>
            <button
              type="button"
              onClick={() => setSelectedArtist("all")}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-sans font-medium whitespace-nowrap transition-colors cursor-pointer border ${
                selectedArtist === "all"
                  ? "bg-white text-black border-white font-semibold"
                  : "bg-white/5 text-white/65 border-white/10 hover:text-white"
              }`}
            >
              All Studio
            </button>
            {artistNames.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => {
                  setSelectedArtist(name);
                  setEntryArtist(name);
                }}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-sans font-medium whitespace-nowrap transition-colors cursor-pointer border ${
                  selectedArtist === name
                    ? "bg-[#C5A059] text-black border-[#C5A059] font-semibold"
                    : "bg-white/5 text-white/65 border-white/10 hover:text-white"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Top 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-zinc-950/90 border border-white/10 rounded-2xl p-5 flex flex-col gap-1.5">
          <span className="text-[10px] font-mono uppercase tracking-widest text-white/45 flex items-center gap-1.5">
            <Banknote size={13} className="text-emerald-400" /> Gross Revenue
          </span>
          <span className="font-serif text-2xl sm:text-3xl text-white">
            {formatNpr(summary.grossRevenue)}
          </span>
          <span className="text-[11px] font-mono text-white/40">
            {summary.paidSessionCount} paid / {summary.sessionCount} sessions
          </span>
        </div>

        <div className="bg-zinc-950/90 border border-white/10 rounded-2xl p-5 flex flex-col gap-1.5">
          <span className="text-[10px] font-mono uppercase tracking-widest text-white/45 flex items-center gap-1.5">
            <Wallet size={13} className="text-[#C5A059]" /> Deposits Collected
          </span>
          <span className="font-serif text-2xl sm:text-3xl text-[#F3DA9A]">
            {formatNpr(summary.totalDeposits)}
          </span>
          <span className="text-[11px] font-mono text-white/40">
            {summary.forfeitedDeposits > 0
              ? `+ ${formatNpr(summary.forfeitedDeposits)} forfeited`
              : "Upfront booking deposits"}
          </span>
        </div>

        <div className="bg-zinc-950/90 border border-white/10 rounded-2xl p-5 flex flex-col gap-1.5">
          <span className="text-[10px] font-mono uppercase tracking-widest text-white/45 flex items-center gap-1.5">
            <Sparkles size={13} className="text-sky-400" /> Total Tips
          </span>
          <span className="font-serif text-2xl sm:text-3xl text-sky-300">
            {formatNpr(summary.totalTips)}
          </span>
          <span className="text-[11px] font-mono text-white/40">
            Artist share ({summary.tipArtistPercent}%): {formatNpr(summary.artistTipShare)}
          </span>
        </div>

        <div className="bg-emerald-950/35 border border-emerald-500/35 rounded-2xl p-5 flex flex-col gap-1.5">
          <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-300 flex items-center gap-1.5">
            <Receipt size={13} /> Net Artist Payout
          </span>
          <span className="font-serif text-2xl sm:text-3xl text-emerald-300">
            {formatNpr(summary.netArtistPayout)}
          </span>
          <span className="text-[11px] font-mono text-emerald-200/70">
            Studio keeps {formatNpr(summary.studioShare)}
          </span>
        </div>
      </div>

      {/* Settlement Waterfall + Advances/Deductions Logger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Commission Waterfall (Replaces Bottom-of-Excel Formulas) */}
        <div className="lg:col-span-6 bg-zinc-950/90 border border-white/10 rounded-3xl p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
            <div>
              <h3 className="font-serif text-xl text-white">
                Monthly Payout Breakdown
              </h3>
              <p className="text-xs text-white/45">
                {effectiveArtist === "all"
                  ? "Combined studio figures — select an artist above for individual settlement"
                  : `Settlement sheet for ${effectiveArtist}`}
              </p>
            </div>

            {/* Split Selectors */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-black/60 border border-white/15 rounded-xl px-2.5 py-1.5 text-[11px] font-mono">
                <Percent size={11} className="text-[#C5A059]" />
                <label htmlFor="commission-rate-select" className="text-white/50">
                  Split
                </label>
                <select
                  id="commission-rate-select"
                  value={commissionRate}
                  onChange={(e) => setCommissionRate(Number(e.target.value))}
                  className="bg-transparent text-white font-bold outline-none cursor-pointer"
                >
                  {[40, 45, 50, 55, 60, 65, 70, 100].map((pct) => (
                    <option key={pct} value={pct} className="bg-zinc-950">
                      {pct}%
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 bg-black/60 border border-white/15 rounded-xl px-2.5 py-1.5 text-[11px] font-mono">
                <label htmlFor="tip-share-select" className="text-white/50">
                  Tip Share
                </label>
                <select
                  id="tip-share-select"
                  value={tipArtistPercent}
                  onChange={(e) => setTipArtistPercent(Number(e.target.value))}
                  className="bg-transparent text-white font-bold outline-none cursor-pointer"
                >
                  <option value={100} className="bg-zinc-950">100%</option>
                  <option value={66.67} className="bg-zinc-950">66.67%</option>
                  <option value={50} className="bg-zinc-950">50%</option>
                  <option value={33.33} className="bg-zinc-950">33.33%</option>
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-3 text-sm font-sans">
            <div className="flex items-center justify-between py-2 border-b border-white/5">
              <span className="text-white/65">Gross Tattoo Revenue</span>
              <span className="font-mono text-white font-semibold">
                {formatNpr(summary.grossRevenue)}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-white/5">
              <span className="text-white/65">
                After Commission ({summary.commissionRate}% Artist /{" "}
                {100 - summary.commissionRate}% Studio)
              </span>
              <span className="font-mono text-emerald-300 font-semibold">
                {formatNpr(summary.artistCommissionShare)}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-white/5">
              <span className="text-white/65">
                + Artist Tip Share ({summary.tipArtistPercent}% of{" "}
                {formatNpr(summary.totalTips)})
              </span>
              <span className="font-mono text-sky-300">
                +{formatNpr(summary.artistTipShare)}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-white/5">
              <span className="text-white/65">− Cash Advances Taken</span>
              <span className="font-mono text-amber-300">
                −{formatNpr(summary.totalAdvances)}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-white/5">
              <span className="text-white/65">
                − Studio Bills &amp; Deductions (Cafe / Khaja / Supplies)
              </span>
              <span className="font-mono text-rose-300">
                −{formatNpr(summary.totalDeductions)}
              </span>
            </div>
            {summary.totalBonuses > 0 && (
              <div className="flex items-center justify-between py-2 border-b border-white/5">
                <span className="text-white/65">+ Bonuses / Adjustments</span>
                <span className="font-mono text-emerald-300">
                  +{formatNpr(summary.totalBonuses)}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 mt-2 border-t border-white/15">
              <span className="font-serif text-lg text-white">
                Final Net Payout
              </span>
              <span className="font-serif text-2xl sm:text-3xl text-emerald-300 font-semibold">
                {formatNpr(summary.netArtistPayout)}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Advances, Cafe/Khaja Bills & Adjustments */}
        <div className="lg:col-span-6 bg-zinc-950/90 border border-white/10 rounded-3xl p-6 flex flex-col gap-5">
          <div>
            <h3 className="font-serif text-xl text-white">
              Advances &amp; Studio Bills
            </h3>
            <p className="text-xs text-white/45">
              Log mid-month cash advances, cafe/khaja tabs, or bonuses deducted during monthly settlement.
            </p>
          </div>

          {!isArtist && (
            <form
              onSubmit={handleAddSettlementEntry}
              className="p-4 rounded-2xl bg-black/60 border border-white/10 space-y-3"
            >
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "advance", label: "Advance Taken" },
                    { id: "deduction", label: "Cafe / Bill" },
                    { id: "bonus", label: "Bonus +" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setEntryType(t.id)}
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-[11px] font-sans font-semibold transition-colors cursor-pointer ${
                      entryType === t.id
                        ? t.id === "bonus"
                          ? "bg-emerald-500 text-black border-emerald-400"
                          : t.id === "advance"
                          ? "bg-amber-400 text-black border-amber-300"
                          : "bg-rose-500 text-white border-rose-400"
                        : "bg-white/5 text-white/60 border-white/10 hover:text-white"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {effectiveArtist === "all" && (
                  <select
                    aria-label="Select artist for entry"
                    value={entryArtist || artistNames[0] || ""}
                    onChange={(e) => setEntryArtist(e.target.value)}
                    className="min-h-[42px] bg-zinc-950 border border-white/15 rounded-xl px-3 text-xs text-white outline-none cursor-pointer"
                  >
                    {artistNames.map((n) => (
                      <option key={n} value={n} className="bg-zinc-950">
                        {n}
                      </option>
                    ))}
                  </select>
                )}

                <input
                  type="text"
                  required
                  placeholder={
                    entryType === "advance"
                      ? "Label (e.g. Mid-month cash advance)"
                      : entryType === "deduction"
                      ? "Label (e.g. Kaffe bills, Khaja)"
                      : "Label (e.g. Referral bonus)"
                  }
                  value={entryLabel}
                  onChange={(e) => setEntryLabel(e.target.value)}
                  className={`min-h-[42px] bg-zinc-950 border border-white/15 focus:border-white/40 rounded-xl px-3 text-xs text-white placeholder:text-white/30 outline-none ${
                    effectiveArtist !== "all" ? "sm:col-span-2" : ""
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <input
                  type="number"
                  required
                  min={1}
                  placeholder="Amount (Rs.)"
                  value={entryAmount}
                  onChange={(e) => setEntryAmount(e.target.value)}
                  className="min-h-[42px] bg-zinc-950 border border-white/15 focus:border-white/40 rounded-xl px-3 text-xs font-mono text-white placeholder:text-white/30 outline-none"
                />
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="min-h-[42px] bg-zinc-950 border border-white/15 rounded-xl px-3 text-xs font-mono text-white outline-none [color-scheme:dark]"
                />
                <button
                  type="submit"
                  disabled={savingEntry || !entryLabel.trim() || !entryAmount}
                  className="col-span-2 sm:col-span-1 min-h-[42px] px-4 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Plus size={14} />
                  <span>{savingEntry ? "Adding..." : "Add"}</span>
                </button>
              </div>
            </form>
          )}

          {/* Logged Entries List */}
          {monthEntries.length === 0 ? (
            <div className="py-8 text-center text-xs text-white/40 border border-dashed border-white/10 rounded-2xl">
              No advances or studio deductions logged for {monthLabel}.
            </div>
          ) : (
            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
              {monthEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="p-3 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[9px] font-mono uppercase font-bold ${
                          entry.entryType === "advance"
                            ? "bg-amber-500/20 text-amber-300"
                            : entry.entryType === "bonus"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-rose-500/20 text-rose-300"
                        }`}
                      >
                        {entry.entryType}
                      </span>
                      <span className="text-xs text-white font-medium truncate">
                        {entry.label}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-white/45 block mt-0.5">
                      {entry.artistName} • {entry.entryDate}
                      {formatBsShort(entry.entryDate)
                        ? ` (${formatBsShort(entry.entryDate)})`
                        : ""}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-mono text-xs font-bold ${
                        entry.entryType === "bonus"
                          ? "text-emerald-300"
                          : "text-amber-200"
                      }`}
                    >
                      {entry.entryType === "bonus" ? "+" : "−"}
                      {formatNpr(entry.amount)}
                    </span>
                    {!isArtist && (
                      <button
                        type="button"
                        aria-label={`Delete ${entry.label}`}
                        disabled={deletingId === entry.id}
                        onClick={() => void handleDeleteEntryClick(entry.id)}
                        className="p-1.5 rounded-lg text-white/40 hover:text-rose-400 hover:bg-white/5 cursor-pointer disabled:opacity-30"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Daily Session Financial Ledger Table (Replaces Excel Monthly Rows) */}
      <div className="bg-zinc-950/90 border border-white/10 rounded-3xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-xl text-white">
              Monthly Session Ledger ({monthBookings.length})
            </h3>
            <p className="text-xs text-white/45">
              Every appointment for {monthLabel} with AD + Nepali BS dates and NPR amounts.
            </p>
          </div>
        </div>

        {monthBookings.length === 0 ? (
          <div className="py-14 text-center text-xs text-white/40">
            No bookings recorded in {monthLabel} for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-sans">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02] text-[10px] font-mono uppercase tracking-wider text-white/45">
                  <th className="py-3 px-4">Date (AD / BS)</th>
                  <th className="py-3 px-4">Client &amp; Concept</th>
                  <th className="py-3 px-4">Artist</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Deposit</th>
                  <th className="py-3 px-4 text-right">Final Payment</th>
                  <th className="py-3 px-4 text-right">Tips</th>
                  <th className="py-3 px-4">Method</th>
                  {!isArtist && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {monthBookings.map((b) => (
                  <tr
                    key={b._id}
                    className="hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono text-white">{b.requestedDate}</div>
                      <div className="text-[10px] font-mono text-[#C5A059]/80">
                        {formatBsShort(b.requestedDate || "")} •{" "}
                        {b.requestedDate
                          ? getDayOfWeekForDate(b.requestedDate).slice(0, 3)
                          : ""}
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-[240px]">
                      <div className="font-medium text-white truncate">
                        {b.clientName}
                      </div>
                      <div className="text-[11px] text-white/45 truncate">
                        {b.concept || b.placement || b.bookingRef}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-white/75">
                      {b.preferredArtist || "Any Artist"}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${
                          b.status === "completed"
                            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                            : b.status === "confirmed"
                            ? "bg-white/10 text-white border-white/20"
                            : b.status === "hold"
                            ? "bg-[#C5A059]/20 text-[#F3DA9A] border-[#C5A059]/40"
                            : b.status === "cancelled"
                            ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                            : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                        }`}
                      >
                        {b.status === "hold" ? "Hold" : b.status || "pending"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[#F3DA9A] whitespace-nowrap">
                      {b.depositAmount ? formatNpr(b.depositAmount) : "—"}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-white font-semibold whitespace-nowrap">
                      {b.finalPayment ? formatNpr(b.finalPayment) : "—"}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-sky-300 whitespace-nowrap">
                      {b.tipAmount ? formatNpr(b.tipAmount) : "—"}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-white/55 font-mono text-[11px]">
                      {b.finalPayment || b.depositAmount
                        ? getPaymentMethodLabel(b.paymentMethod)
                        : "—"}
                    </td>
                    {!isArtist && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {b.status === "confirmed" && (
                            <button
                              type="button"
                              onClick={() => onCompleteSession(b)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-black border border-emerald-500/30 text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <CheckCircle2 size={11} />
                              <span>Pay</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditBooking(b)}
                            aria-label={`Edit payment for ${b.clientName}`}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-white/65 hover:text-white border border-white/10 cursor-pointer"
                          >
                            <Edit3 size={12} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
