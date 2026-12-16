"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Image as ImageIcon, Layers } from "lucide-react";
import PortfolioManager from "@/components/admin/PortfolioManager";
import SiteVisualsManager from "@/components/admin/SiteVisualsManager";
import type { Artwork, Artist, SiteSettings } from "@/lib/supabase/queries";

interface MediaGalleryHubProps {
  isAdmin: boolean;
  artworks: Artwork[];
  categories: string[];
  artists: Artist[];
  siteSettings: SiteSettings | null;
  featuredLimit: number;
  isSavingCategories: boolean;
  onSaveCategories: (list: string[]) => Promise<void>;
  onRenameCategory: (oldTitle: string, newTitle: string) => Promise<void>;
  onRequestRemoveCategory: (index: number, usageCount: number) => void;
  onDeleteArtwork: (id: string) => void;
  onToggleFeatured: (artwork: Artwork) => Promise<void>;
  onChangeFeaturedLimit: (nextLimit: number) => Promise<void>;
  onRefresh: (toastMessage: string) => Promise<void>;
  onSiteMediaUpdated: (
    slot: "hero" | "studioHome" | "studioInterior" | "studioWorkstation",
    nextUrl: string,
    message: string
  ) => void;
  onRequestConfirm: (opts: {
    title: string;
    message: string;
    confirmText: string;
    onConfirm: () => Promise<void>;
  }) => void;
  onToast: (msg: string) => void;
}

export default function MediaGalleryHub({
  isAdmin,
  artworks,
  categories,
  artists,
  siteSettings,
  featuredLimit,
  isSavingCategories,
  onSaveCategories,
  onRenameCategory,
  onRequestRemoveCategory,
  onDeleteArtwork,
  onToggleFeatured,
  onChangeFeaturedLimit,
  onRefresh,
  onSiteMediaUpdated,
  onRequestConfirm,
  onToast,
}: MediaGalleryHubProps) {
  const [subTab, setSubTab] = useState<"portfolio" | "visuals">("portfolio");
  const activeSubTab = isAdmin ? subTab : "portfolio";

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col gap-10"
    >
      {/* Header + Sub-Tab Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-col gap-2">
          <span className="font-sans text-[10px] uppercase tracking-[0.3em] text-[#C5A059] font-semibold">
            Visual Content Management
          </span>
          <h1 className="text-3xl md:text-5xl font-serif text-white">
            Media <span className="italic">&amp; Gallery.</span>
          </h1>
          <p className="text-white/50 font-sans text-sm font-light max-w-2xl">
            Curate your public tattoo portfolio, control gallery style tabs, and replace Homepage &amp; Studio showcase photographs.
          </p>
        </div>

        {/* Sub-Tab Switcher */}
        <div
          role="tablist"
          aria-label="Media and Gallery sections"
          className="flex items-center gap-1.5 bg-white/5 p-1.5 rounded-2xl border border-white/10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === "portfolio"}
            data-testid="media-subtab-portfolio"
            onClick={() => setSubTab("portfolio")}
            className={`min-h-[40px] px-4 py-2 rounded-xl font-sans text-xs tracking-wider uppercase font-semibold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === "portfolio"
                ? "bg-white text-black shadow-md font-bold"
                : "text-white/60 hover:text-white"
            }`}
          >
            <ImageIcon size={14} />
            <span>Portfolio Gallery</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                activeSubTab === "portfolio"
                  ? "bg-black/15 text-black font-bold"
                  : "bg-white/10 text-white/60"
              }`}
            >
              {artworks.length}
            </span>
          </button>

          {isAdmin && (
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === "visuals"}
              data-testid="media-subtab-visuals"
              onClick={() => setSubTab("visuals")}
              className={`min-h-[40px] px-4 py-2 rounded-xl font-sans text-xs tracking-wider uppercase font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                activeSubTab === "visuals"
                  ? "bg-gradient-to-r from-[#C5A059] to-[#D4AF37] text-black shadow-md shadow-[#C5A059]/20 font-bold"
                  : "text-white/60 hover:text-[#C5A059]"
              }`}
            >
              <Layers size={14} />
              <span>Site Visuals</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                  activeSubTab === "visuals"
                    ? "bg-black/20 text-black font-extrabold"
                    : "bg-[#C5A059]/20 text-[#C5A059]"
                }`}
              >
                4
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tab Content */}
      {activeSubTab === "portfolio" ? (
        <PortfolioManager
          artworks={artworks}
          categories={categories}
          artists={artists}
          featuredLimit={featuredLimit}
          isSavingCategories={isSavingCategories}
          onSaveCategories={onSaveCategories}
          onRenameCategory={onRenameCategory}
          onRequestRemoveCategory={onRequestRemoveCategory}
          onDeleteArtwork={onDeleteArtwork}
          onToggleFeatured={onToggleFeatured}
          onChangeFeaturedLimit={onChangeFeaturedLimit}
          onRefresh={onRefresh}
        />
      ) : (
        <SiteVisualsManager
          siteSettings={siteSettings}
          onUpdated={onSiteMediaUpdated}
          onRequestConfirm={onRequestConfirm}
          onToast={onToast}
        />
      )}
    </motion.div>
  );
}
