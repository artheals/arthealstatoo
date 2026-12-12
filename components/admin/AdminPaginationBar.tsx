"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

export type PaginationToken = number | "ellipsis-left" | "ellipsis-right";

/**
 * Generates compact page number tokens with ellipses when page counts exceed 7.
 */
export function getPaginationTokens(current: number, total: number): PaginationToken[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const tokens: PaginationToken[] = [1];
  const windowStart = Math.max(2, current - 1);
  const windowEnd = Math.min(total - 1, current + 1);

  if (windowStart > 2) {
    tokens.push("ellipsis-left");
  }
  for (let p = windowStart; p <= windowEnd; p++) {
    tokens.push(p);
  }
  if (windowEnd < total - 1) {
    tokens.push("ellipsis-right");
  }
  tokens.push(total);
  return tokens;
}

interface AdminPaginationBarProps {
  totalItems: number;
  currentPage: number;
  pageSize: number;
  pageSizeOptions: readonly number[];
  singularLabel: string;
  pluralLabel: string;
  ariaLabel: string;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}

/**
 * Reusable footer pagination bar with item range summary, per-page selector,
 * and compact ellipsis page buttons.
 */
export default function AdminPaginationBar({
  totalItems,
  currentPage,
  pageSize,
  pageSizeOptions,
  singularLabel,
  pluralLabel,
  ariaLabel,
  onPageChange,
  onPageSizeChange,
}: AdminPaginationBarProps) {
  if (totalItems <= 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalItems);
  const tokens = getPaginationTokens(safePage, totalPages);

  return (
    <nav
      aria-label={ariaLabel}
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-5 border-t border-white/10"
    >
      <div className="flex flex-wrap items-center gap-3 sm:gap-4">
        <span className="text-xs font-mono text-white/55 tabular-nums">
          Showing{" "}
          <strong className="text-white/90">
            {startItem}–{endItem}
          </strong>{" "}
          of <strong className="text-white/90">{totalItems}</strong>{" "}
          {totalItems === 1 ? singularLabel : pluralLabel}
        </span>

        <div
          role="group"
          aria-label={`Items per page (${pluralLabel})`}
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/50 border border-white/10"
        >
          <span className="text-[10px] font-mono uppercase tracking-wider text-white/40 px-2">
            Show
          </span>
          {pageSizeOptions.map((sizeOpt) => {
            const active = pageSize === sizeOpt;
            return (
              <button
                key={sizeOpt}
                type="button"
                aria-pressed={active}
                onClick={() => onPageSizeChange(sizeOpt)}
                className={`min-h-[34px] min-w-[36px] px-2.5 rounded-lg text-xs font-mono transition-colors cursor-pointer ${
                  active
                    ? "bg-white text-black font-bold"
                    : "text-white/60 hover:text-white hover:bg-white/10"
                }`}
              >
                {sizeOpt}
              </button>
            );
          })}
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            className="min-h-[40px] px-3 rounded-xl border border-white/15 text-xs uppercase tracking-wider text-white/75 hover:text-white hover:bg-white/5 disabled:opacity-35 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer transition-colors"
          >
            <ChevronLeft size={14} />
            <span>Prev</span>
          </button>

          {tokens.map((token) =>
            typeof token === "number" ? (
              <button
                key={token}
                type="button"
                aria-current={safePage === token ? "page" : undefined}
                onClick={() => onPageChange(token)}
                className={`min-h-[40px] min-w-[40px] px-3 rounded-xl text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                  safePage === token
                    ? "bg-white text-black border-white"
                    : "bg-white/5 text-white/65 border-white/10 hover:text-white hover:bg-white/10"
                }`}
              >
                {token}
              </button>
            ) : (
              <span
                key={token}
                aria-hidden="true"
                className="min-h-[40px] min-w-[32px] flex items-center justify-center text-xs font-mono text-white/40 select-none"
              >
                &hellip;
              </span>
            )
          )}

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            className="min-h-[40px] px-3 rounded-xl border border-white/15 text-xs uppercase tracking-wider text-white/75 hover:text-white hover:bg-white/5 disabled:opacity-35 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer transition-colors"
          >
            <span>Next</span>
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </nav>
  );
}
