import type {
  Booking,
  DepositStatus,
  PaymentMethod,
  SettlementEntry,
} from "@/types/supabase";
import { formatBsShort } from "@/lib/nepali-date";
import { getDayOfWeekForDate } from "@/lib/slots";

export const PAYMENT_METHOD_OPTIONS: readonly {
  id: PaymentMethod;
  label: string;
}[] = [
  { id: "cash", label: "Cash" },
  { id: "esewa", label: "eSewa" },
  { id: "fonepay", label: "Fonepay / QR" },
  { id: "bank", label: "Bank Transfer" },
  { id: "card", label: "Card" },
  { id: "mixed", label: "Split / Mixed" },
];

export const DEPOSIT_STATUS_OPTIONS: readonly {
  id: DepositStatus;
  label: string;
}[] = [
  { id: "unpaid", label: "Unpaid" },
  { id: "paid", label: "Paid" },
  { id: "forfeited", label: "Forfeited (No-Show / Late Cancel)" },
  { id: "refunded", label: "Refunded" },
];

export function formatNpr(amount: number | null | undefined): string {
  const safe = Math.round(Number(amount) || 0);
  const abs = Math.abs(safe).toLocaleString("en-IN");
  return safe < 0 ? `-Rs. ${abs}` : `Rs. ${abs}`;
}

export function getPaymentMethodLabel(method?: PaymentMethod | string | null): string {
  const match = PAYMENT_METHOD_OPTIONS.find((m) => m.id === method);
  return match ? match.label : "Cash";
}

export function sanitizeNprAmount(value: unknown): number {
  const num = typeof value === "number" ? value : Number(String(value ?? "").replace(/,/g, "").trim());
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(Math.round(num), 10_000_000);
}

export interface SettlementSummary {
  sessionCount: number;
  paidSessionCount: number;
  grossRevenue: number;
  totalDeposits: number;
  forfeitedDeposits: number;
  totalTips: number;
  commissionRate: number; // e.g. 50
  artistCommissionShare: number;
  studioShare: number;
  tipArtistPercent: number; // e.g. 100 or 66.67
  artistTipShare: number;
  studioTipPoolShare: number;
  totalAdvances: number;
  totalDeductions: number;
  totalBonuses: number;
  netArtistPayout: number;
}

export function computeMonthlySettlement(params: {
  bookings: Booking[];
  entries: SettlementEntry[];
  commissionRate: number;
  tipArtistPercent: number;
}): SettlementSummary {
  const { bookings, entries, commissionRate, tipArtistPercent } = params;

  let grossRevenue = 0;
  let totalDeposits = 0;
  let forfeitedDeposits = 0;
  let totalTips = 0;
  let paidSessionCount = 0;

  for (const b of bookings) {
    const dep = Math.max(0, b.depositAmount || 0);
    const fin = Math.max(0, b.finalPayment || 0);
    const tip = Math.max(0, b.tipAmount || 0);

    if (b.depositStatus === "paid") {
      totalDeposits += dep;
    } else if (b.depositStatus === "forfeited") {
      forfeitedDeposits += dep;
    }

    if (b.status !== "cancelled") {
      grossRevenue += fin;
      totalTips += tip;
      if (fin > 0) paidSessionCount += 1;
    } else if (b.depositStatus === "forfeited" && dep > 0) {
      // Cancelled sessions with retained/forfeited deposit still contribute retained amount
      grossRevenue += dep;
    }
  }

  const clampedCommission = Math.max(0, Math.min(100, commissionRate));
  const clampedTipShare = Math.max(0, Math.min(100, tipArtistPercent));

  const artistCommissionShare = Math.round((grossRevenue * clampedCommission) / 100);
  const studioShare = grossRevenue - artistCommissionShare;
  const artistTipShare = Math.round((totalTips * clampedTipShare) / 100);
  const studioTipPoolShare = totalTips - artistTipShare;

  let totalAdvances = 0;
  let totalDeductions = 0;
  let totalBonuses = 0;
  for (const e of entries) {
    const amt = Math.max(0, e.amount || 0);
    if (e.entryType === "advance") totalAdvances += amt;
    else if (e.entryType === "deduction") totalDeductions += amt;
    else if (e.entryType === "bonus") totalBonuses += amt;
  }

  const netArtistPayout =
    artistCommissionShare + artistTipShare + totalBonuses - totalAdvances - totalDeductions;

  return {
    sessionCount: bookings.length,
    paidSessionCount,
    grossRevenue,
    totalDeposits,
    forfeitedDeposits,
    totalTips,
    commissionRate: clampedCommission,
    artistCommissionShare,
    studioShare,
    tipArtistPercent: clampedTipShare,
    artistTipShare,
    studioTipPoolShare,
    totalAdvances,
    totalDeductions,
    totalBonuses,
    netArtistPayout,
  };
}

function csvCell(val: string | number | null | undefined): string {
  const str = String(val ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an Excel-ready UTF-8 BOM CSV containing every appointment row
 * (with AD + Nepali BS dates) plus the complete monthly settlement breakdown.
 */
export function buildSettlementCsv(params: {
  monthLabel: string;
  artistLabel: string;
  bookings: Booking[];
  entries: SettlementEntry[];
  summary: SettlementSummary;
}): string {
  const { monthLabel, artistLabel, bookings, entries, summary } = params;
  const lines: string[] = [];

  lines.push([csvCell("Art Heals Tattoo Studio — Monthly Booking & Settlement Ledger")].join(","));
  lines.push([csvCell("Period"), csvCell(monthLabel), csvCell("Artist"), csvCell(artistLabel)].join(","));
  lines.push("");

  lines.push(
    [
      "Date (AD)",
      "Nepali Date (BS)",
      "Day",
      "Booking Ref",
      "Client Name",
      "Phone",
      "Time Slot",
      "Resident Artist",
      "Status",
      "Deposit (NPR)",
      "Deposit Status",
      "Final Payment (NPR)",
      "Tips (NPR)",
      "Payment Method",
      "Placement / Size",
      "Tattoo Details & Notes",
    ]
      .map(csvCell)
      .join(",")
  );

  for (const b of bookings) {
    const details = [b.concept, b.adminNotes].filter(Boolean).join(" | ");
    const spec = [b.placement, b.size].filter(Boolean).join(" / ");
    lines.push(
      [
        b.requestedDate || "",
        formatBsShort(b.requestedDate || ""),
        b.requestedDate ? getDayOfWeekForDate(b.requestedDate) : "",
        b.bookingRef || "",
        b.clientName || "",
        b.clientPhone || "",
        b.requestedTimeSlot || "",
        b.preferredArtist || "Any Resident Artist",
        b.status || "pending",
        b.depositAmount || 0,
        b.depositStatus || "unpaid",
        b.finalPayment || 0,
        b.tipAmount || 0,
        getPaymentMethodLabel(b.paymentMethod),
        spec,
        details,
      ]
        .map(csvCell)
        .join(",")
    );
  }

  lines.push("");
  lines.push([csvCell("MONTHLY SETTLEMENT SUMMARY")].join(","));
  lines.push([csvCell("Gross Tattoo Revenue (NPR)"), csvCell(summary.grossRevenue)].join(","));
  lines.push([csvCell("Total Deposits Paid (NPR)"), csvCell(summary.totalDeposits)].join(","));
  lines.push([csvCell(`Artist Commission (${summary.commissionRate}%)`), csvCell(summary.artistCommissionShare)].join(","));
  lines.push([csvCell(`Studio Share (${100 - summary.commissionRate}%)`), csvCell(summary.studioShare)].join(","));
  lines.push([csvCell("Total Tips Recorded (NPR)"), csvCell(summary.totalTips)].join(","));
  lines.push([csvCell(`Artist Tip Share (${summary.tipArtistPercent}%)`), csvCell(summary.artistTipShare)].join(","));
  lines.push([csvCell("Less: Advances Taken (NPR)"), csvCell(-summary.totalAdvances)].join(","));
  lines.push([csvCell("Less: Studio Deductions / Bills (NPR)"), csvCell(-summary.totalDeductions)].join(","));
  if (summary.totalBonuses > 0) {
    lines.push([csvCell("Plus: Bonuses / Adjustments (NPR)"), csvCell(summary.totalBonuses)].join(","));
  }
  lines.push([csvCell("NET PAYOUT TO ARTIST (NPR)"), csvCell(summary.netArtistPayout)].join(","));

  if (entries.length > 0) {
    lines.push("");
    lines.push([csvCell("ADVANCES, DEDUCTIONS & ADJUSTMENTS")].join(","));
    lines.push(["Date", "Artist", "Type", "Label", "Amount (NPR)", "Notes"].map(csvCell).join(","));
    for (const e of entries) {
      lines.push(
        [e.entryDate, e.artistName, e.entryType, e.label, e.amount, e.notes || ""]
          .map(csvCell)
          .join(",")
      );
    }
  }

  // UTF-8 BOM so Microsoft Excel opens Nepali/English UTF-8 text cleanly
  return "\uFEFF" + lines.join("\r\n");
}
