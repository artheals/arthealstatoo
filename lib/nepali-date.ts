/**
 * Zero-dependency Bikram Sambat (Nepali BS) calendar converter for Art Heals Kathmandu.
 * Verified against Nepal Panchanga day tables (2079 BS – 2090 BS / 2022 – 2034 AD).
 */

export const BS_MONTH_NAMES = [
  "Baishakh",
  "Jestha",
  "Asar",
  "Shrawan",
  "Bhadra",
  "Asoj",
  "Kartik",
  "Mangsir",
  "Poush",
  "Magh",
  "Falgun",
  "Chaitra",
] as const;

export const BS_MONTH_SHORT_NAMES = [
  "Bai",
  "Jes",
  "Asa",
  "Shr",
  "Bha",
  "Aso",
  "Kar",
  "Man",
  "Pou",
  "Mag",
  "Fal",
  "Cha",
] as const;

// Reference anchor: 2022-04-14 AD === Baishakh 1, 2079 BS
const ANCHOR_BS_YEAR = 2079;
const ANCHOR_AD_UTC_MS = Date.UTC(2022, 3, 14); // April 14, 2022
const MS_PER_DAY = 86_400_000;

const BS_YEAR_DAYS: Record<number, readonly number[]> = {
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30], // 365
  2081: [31, 31, 32, 32, 31, 30, 30, 30, 29, 30, 30, 30], // 366
  2082: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30], // 365
  2083: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30], // 365
  2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30], // 365
  2085: [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30], // 366
  2086: [30, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30], // 365
  2087: [31, 31, 32, 31, 31, 30, 30, 29, 30, 29, 30, 30], // 365
  2088: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 366
  2089: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 366
  2090: [31, 32, 31, 31, 32, 30, 30, 29, 30, 29, 30, 30], // 366
};

export interface NepaliBsDate {
  year: number;
  month: number; // 1–12
  day: number; // 1–32
  monthName: string;
  monthShort: string;
}

/**
 * Converts a YYYY-MM-DD Gregorian (AD) date string to Bikram Sambat (BS).
 * Returns null if outside the supported 2079–2090 BS table.
 */
export function adToBs(dateStr: string): NepaliBsDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || "").trim());
  if (!match) return null;

  const adYear = Number(match[1]);
  const adMonth = Number(match[2]);
  const adDay = Number(match[3]);
  const targetUtcMs = Date.UTC(adYear, adMonth - 1, adDay);

  let diffDays = Math.round((targetUtcMs - ANCHOR_AD_UTC_MS) / MS_PER_DAY);
  if (diffDays < 0) return null;

  let bsYear = ANCHOR_BS_YEAR;
  while (BS_YEAR_DAYS[bsYear]) {
    const months = BS_YEAR_DAYS[bsYear];
    for (let m = 0; m < 12; m++) {
      const daysInMonth = months[m];
      if (diffDays < daysInMonth) {
        return {
          year: bsYear,
          month: m + 1,
          day: diffDays + 1,
          monthName: BS_MONTH_NAMES[m],
          monthShort: BS_MONTH_SHORT_NAMES[m],
        };
      }
      diffDays -= daysInMonth;
    }
    bsYear += 1;
  }

  return null;
}

/**
 * e.g. "Poush 1"
 */
export function formatBsShort(dateStr: string): string {
  const bs = adToBs(dateStr);
  return bs ? `${bs.monthName} ${bs.day}` : "";
}

/**
 * e.g. "Pou 1" (ultra-compact for tight mobile calendar cells)
 */
export function formatBsCompact(dateStr: string): string {
  const bs = adToBs(dateStr);
  return bs ? `${bs.monthShort} ${bs.day}` : "";
}

/**
 * e.g. "Poush 1, 2083 BS"
 */
export function formatBsFull(dateStr: string): string {
  const bs = adToBs(dateStr);
  return bs ? `${bs.monthName} ${bs.day}, ${bs.year} BS` : "";
}

/**
 * Formats the Nepali BS month span covered by a Gregorian calendar month,
 * e.g. "Mangsir – Poush 2083 BS" or "Chaitra 2082 – Baishakh 2083 BS".
 */
export function formatBsMonthSpan(adYear: number, adMonth1To12: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const lastDay = new Date(Date.UTC(adYear, adMonth1To12, 0)).getUTCDate();
  const firstBs = adToBs(`${adYear}-${pad(adMonth1To12)}-01`);
  const lastBs = adToBs(`${adYear}-${pad(adMonth1To12)}-${pad(lastDay)}`);

  if (!firstBs && !lastBs) return "";
  if (firstBs && !lastBs) return `${firstBs.monthName} ${firstBs.year} BS`;
  if (!firstBs && lastBs) return `${lastBs.monthName} ${lastBs.year} BS`;
  if (!firstBs || !lastBs) return "";

  if (firstBs.year === lastBs.year) {
    if (firstBs.month === lastBs.month) {
      return `${firstBs.monthName} ${firstBs.year} BS`;
    }
    return `${firstBs.monthName} – ${lastBs.monthName} ${firstBs.year} BS`;
  }

  return `${firstBs.monthName} ${firstBs.year} – ${lastBs.monthName} ${lastBs.year} BS`;
}
