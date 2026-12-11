"use client";

import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  LayoutGrid,
  Check,
  type LucideIcon,
} from "lucide-react";

export type AdminTabId =
  | "overview"
  | "analytics"
  | "settings"
  | "staff"
  | "portfolio"
  | "artists"
  | "aftercare"
  | "healingProjects"
  | "bookings";

export interface AdminSectionCardItem {
  id: Exclude<AdminTabId, "overview">;
  label: string;
  description: string;
  ctaLabel: string;
  group: "operations" | "content";
  icon: LucideIcon;
  badgeText?: string;
  badgeTone?: "emerald" | "amber" | "gold" | "rose" | "neutral";
  accentTone?: "emerald" | "gold" | "sky" | "neutral";
  highlight?: boolean;
}

const BADGE_CLASSES: Record<
  NonNullable<AdminSectionCardItem["badgeTone"]>,
  string
> = {
  emerald: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  amber: "bg-amber-500/20 text-amber-300 border-amber-500/40 font-bold",
  gold: "bg-[#C5A059]/15 text-[#E5C98B] border-[#C5A059]/35",
  rose: "bg-rose-500/15 text-rose-300 border-rose-500/35",
  neutral: "bg-white/[0.08] text-white/75 border-white/15",
};

const ICON_BOX_CLASSES: Record<
  NonNullable<AdminSectionCardItem["accentTone"]>,
  string
> = {
  emerald: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  gold: "bg-[#C5A059]/15 text-[#E5C98B] border-[#C5A059]/30",
  sky: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  neutral: "bg-white/[0.06] text-white/85 border-white/15",
};

interface AdminSectionBreadcrumbProps {
  activeTab: Exclude<AdminTabId, "overview">;
  sections: AdminSectionCardItem[];
  onNavigate: (tab: AdminTabId) => void;
}

/**
 * Full-width section navigation bar displayed inside any opened section:
 * Left: 1-click "All Sections" back button + current section title
 * Right: Compact "Switch Section" menu for instant 1-click hopping between sections
 */
export function AdminSectionBreadcrumb({
  activeTab,
  sections,
  onNavigate,
}: AdminSectionBreadcrumbProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const currentSection = sections.find((s) => s.id === activeTab);
  const CurrentIcon = currentSection?.icon;

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <div className="mb-8 pb-5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
      {/* Left: Back to Hub + Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          data-testid="back-to-hub-btn"
          onClick={() => onNavigate("overview")}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/15 hover:border-white/30 text-white text-xs font-sans uppercase tracking-wider font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
        >
          <ArrowLeft size={15} />
          <span>All Sections</span>
        </button>

        <span className="text-white/25 font-mono text-sm select-none" aria-hidden="true">
          /
        </span>

        <div
          aria-current="page"
          className="inline-flex items-center gap-2 text-sm sm:text-base font-medium text-white"
        >
          {CurrentIcon && <CurrentIcon size={16} className="text-emerald-400 shrink-0" />}
          <span>{currentSection?.label || activeTab}</span>
        </div>
      </nav>

      {/* Right: 1-Click Section Switcher */}
      {sections.length > 1 && (
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            data-testid="section-switcher-btn"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.10] border border-white/15 hover:border-white/30 text-white/85 hover:text-white text-xs font-sans uppercase tracking-wider font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
          >
            <LayoutGrid size={14} className="text-white/60" />
            <span>Switch Section</span>
            <ChevronDown
              size={14}
              className={`text-white/50 transition-transform duration-200 ${
                menuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Jump to admin section"
              className="absolute right-0 mt-2 w-72 rounded-2xl bg-[#0e1017] border border-white/15 shadow-2xl shadow-black/80 p-2 z-50 flex flex-col gap-1"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigate("overview");
                }}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl text-left text-xs font-sans uppercase tracking-wider text-white/75 hover:text-white hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <LayoutGrid size={15} className="text-white/50 shrink-0" />
                <span className="font-semibold">All Sections (Home)</span>
              </button>

              <div className="h-px bg-white/10 my-1" />

              {sections.map((section) => {
                const Icon = section.icon;
                const isCurrent = section.id === activeTab;
                return (
                  <button
                    key={section.id}
                    type="button"
                    role="menuitem"
                    data-testid={`switcher-item-${section.id}`}
                    onClick={() => {
                      setMenuOpen(false);
                      onNavigate(section.id);
                    }}
                    className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-left text-xs font-sans flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isCurrent
                        ? "bg-white text-black font-bold"
                        : "text-white/80 hover:text-white hover:bg-white/[0.08]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <Icon
                        size={15}
                        className={isCurrent ? "text-black shrink-0" : "text-white/55 shrink-0"}
                      />
                      <span className="truncate">{section.label}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      {section.badgeText && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                            isCurrent
                              ? "bg-black/15 text-black"
                              : "bg-white/10 text-white/70"
                          }`}
                        >
                          {section.badgeText}
                        </span>
                      )}
                      {isCurrent && <Check size={14} className="text-black" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface AdminCardHubGridProps {
  sections: AdminSectionCardItem[];
  onSelect: (tab: Exclude<AdminTabId, "overview">) => void;
}

/**
 * Grouped Hub-and-Spoke Card Grid for the main Admin Control Room.
 */
export function AdminCardHubGrid({ sections, onSelect }: AdminCardHubGridProps) {
  const operationsCards = sections.filter((s) => s.group === "operations");
  const contentCards = sections.filter((s) => s.group === "content");

  const renderCard = (card: AdminSectionCardItem) => {
    const Icon = card.icon;
    const iconBoxClass = ICON_BOX_CLASSES[card.accentTone || "neutral"];
    const badgeClass = BADGE_CLASSES[card.badgeTone || "neutral"];

    return (
      <button
        key={card.id}
        type="button"
        data-testid={`hub-card-${card.id}`}
        onClick={() => onSelect(card.id)}
        className={`group text-left rounded-2xl p-6 border transition-colors duration-200 cursor-pointer flex flex-col justify-between gap-5 min-h-[178px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
          card.highlight
            ? "bg-emerald-500/[0.07] hover:bg-emerald-500/[0.12] border-emerald-500/35 hover:border-emerald-400/60"
            : "bg-white/[0.03] hover:bg-white/[0.06] border-white/10 hover:border-white/25"
        }`}
      >
        <div className="space-y-4">
          {/* Top row: Icon + Live Badge */}
          <div className="flex items-start justify-between gap-3">
            <div
              className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${iconBoxClass}`}
            >
              <Icon size={20} />
            </div>

            {card.badgeText && (
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-mono border shrink-0 ${badgeClass}`}
              >
                {card.badgeText}
              </span>
            )}
          </div>

          {/* Title + Plain-English Description */}
          <div className="space-y-1.5">
            <h3 className="font-serif text-xl md:text-2xl text-white group-hover:text-white transition-colors">
              {card.label}
            </h3>
            <p className="text-xs sm:text-[13px] text-white/55 font-sans leading-relaxed">
              {card.description}
            </p>
          </div>
        </div>

        {/* Bottom CTA row */}
        <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs font-sans uppercase tracking-wider font-semibold">
          <span
            className={
              card.highlight
                ? "text-emerald-300"
                : "text-white/65 group-hover:text-white transition-colors"
            }
          >
            {card.ctaLabel}
          </span>
          <ArrowRight
            size={15}
            className={`transition-transform duration-200 group-hover:translate-x-1 ${
              card.highlight ? "text-emerald-400" : "text-white/45 group-hover:text-white"
            }`}
          />
        </div>
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-10">
      {operationsCards.length > 0 && (
        <section aria-labelledby="hub-group-operations" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="hub-group-operations"
              className="font-sans text-[11px] uppercase tracking-[0.25em] text-emerald-400 font-bold"
            >
              Daily Operations
            </h2>
            <span className="text-xs text-white/35 font-sans">
              Bookings, analytics &amp; studio team
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {operationsCards.map(renderCard)}
          </div>
        </section>
      )}

      {contentCards.length > 0 && (
        <section aria-labelledby="hub-group-content" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="hub-group-content"
              className="font-sans text-[11px] uppercase tracking-[0.25em] text-white/60 font-bold"
            >
              Website &amp; Studio Settings
            </h2>
            <span className="text-xs text-white/35 font-sans">
              Manage public site content, hours &amp; email automation
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {contentCards.map(renderCard)}
          </div>
        </section>
      )}
    </div>
  );
}
