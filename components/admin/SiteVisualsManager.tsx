"use client";

import { useState, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Upload,
  RotateCcw,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  Sparkles,
  Image as ImageIcon,
} from "lucide-react";
import { imageUrl, type SiteSettings } from "@/lib/supabase/queries";
import {
  optimizeImageForUpload,
  formatFileBytes,
  validateClientImageFile,
  MAX_SERVER_IMAGE_BYTES,
} from "@/lib/image-optimize";

type SiteMediaSlotKey =
  | "hero"
  | "editorial"
  | "studioHome"
  | "studioInterior"
  | "studioWorkstation";

interface SlotDefinition {
  key: SiteMediaSlotKey;
  group: "homepage" | "studio";
  title: string;
  placement: string;
  recommendedSize: string;
  aspectClass: string;
  maxDimension: number;
  defaultUrl: string;
  getCurrentUrl: (s: SiteSettings | null) => string;
}

const SITE_VISUAL_SLOTS: SlotDefinition[] = [
  {
    key: "hero",
    group: "homepage",
    title: "Hero Banner",
    placement: "Full-screen top section on Homepage",
    recommendedSize: "1920 × 1080 landscape (16:9)",
    aspectClass: "aspect-video",
    maxDimension: 1920,
    defaultUrl: "/images/hero/stupa.jpg",
    getCurrentUrl: (s) => s?.hero_image_url || "/images/hero/stupa.jpg",
  },
  {
    key: "editorial",
    group: "homepage",
    title: "Healing Projects Feature",
    placement: "Split-screen left photo in Healing Projects section",
    recommendedSize: "1200 × 1500 portrait (4:5)",
    aspectClass: "aspect-[4/5]",
    maxDimension: 1600,
    defaultUrl: "/images/healing-projects-editorial.png",
    getCurrentUrl: (s) =>
      s?.editorial_image_url || "/images/healing-projects-editorial.png",
  },
  {
    key: "studioHome",
    group: "homepage",
    title: "The Sanctuary (Studio Showcase)",
    placement: "Right column photo in \"The Sanctuary — Built Around the Craft\" section",
    recommendedSize: "1200 × 1500 portrait (4:5)",
    aspectClass: "aspect-[4/5]",
    maxDimension: 1600,
    defaultUrl: "/images/studio/sanctuary-architectural.png",
    getCurrentUrl: (s) =>
      s?.studio_image_url || "/images/studio/sanctuary-architectural.png",
  },
  {
    key: "studioInterior",
    group: "studio",
    title: "The Studio (Interior)",
    placement: "Large left visual on /studio page",
    recommendedSize: "1400 × 1400 square or portrait",
    aspectClass: "aspect-[4/5]",
    maxDimension: 1600,
    defaultUrl: "/images/hero.png",
    getCurrentUrl: (s) =>
      s?.studio_page_interior_image_url || "/images/hero.png",
  },
  {
    key: "studioWorkstation",
    group: "studio",
    title: "The Workstation",
    placement: "Top-right visual on /studio page",
    recommendedSize: "1400 × 900 landscape (16:10)",
    aspectClass: "aspect-[16/10]",
    maxDimension: 1600,
    defaultUrl: "/images/studio/sanctuary-architectural.png",
    getCurrentUrl: (s) =>
      s?.studio_page_workstation_image_url ||
      "/images/studio/sanctuary-architectural.png",
  },
];

interface SiteVisualsManagerProps {
  siteSettings: SiteSettings | null;
  onUpdated: (slot: SiteMediaSlotKey, nextUrl: string, message: string) => void;
  onRequestConfirm: (opts: {
    title: string;
    message: string;
    confirmText: string;
    onConfirm: () => Promise<void>;
  }) => void;
  onToast: (msg: string) => void;
}

export default function SiteVisualsManager({
  siteSettings,
  onUpdated,
  onRequestConfirm,
  onToast,
}: SiteVisualsManagerProps) {
  const [busySlot, setBusySlot] = useState<SiteMediaSlotKey | null>(null);
  const [draggingSlot, setDraggingSlot] = useState<SiteMediaSlotKey | null>(null);
  const [lastOptimized, setLastOptimized] = useState<Record<string, string>>({});
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const handleUpload = async (slot: SlotDefinition, rawFile: File | null) => {
    if (!rawFile) return;

    const check = validateClientImageFile(rawFile);
    if (!check.ok) {
      onToast(check.error);
      const inputEl = inputRefs.current[slot.key];
      if (inputEl) inputEl.value = "";
      return;
    }

    setBusySlot(slot.key);

    try {
      const optimized = await optimizeImageForUpload(rawFile, {
        maxDimension: slot.maxDimension,
        quality: 0.88,
      });

      if (optimized.file.size > MAX_SERVER_IMAGE_BYTES) {
        onToast("Optimized image still exceeds the 10 MB limit. Please choose a smaller photo.");
        return;
      }

      const fd = new FormData();
      fd.append("action", "upload");
      fd.append("slot", slot.key);
      fd.append("image", optimized.file);

      const res = await fetch("/api/admin/site-media", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.success) {
        onToast(data?.error || `Failed to update ${slot.title}`);
        return;
      }

      if (optimized.wasOptimized) {
        setLastOptimized((prev) => ({
          ...prev,
          [slot.key]: `${formatFileBytes(optimized.originalBytes)} → ${formatFileBytes(optimized.optimizedBytes)} WebP`,
        }));
      }

      onUpdated(
        slot.key,
        data.url,
        `${slot.title} updated live on arthealstattoo.com!`
      );
    } catch {
      onToast(`Network error uploading ${slot.title}`);
    } finally {
      setBusySlot(null);
      const inputEl = inputRefs.current[slot.key];
      if (inputEl) inputEl.value = "";
    }
  };

  const handleReset = (slot: SlotDefinition) => {
    onRequestConfirm({
      title: `Reset ${slot.title}`,
      message: `Revert "${slot.title}" back to the studio default image? Your custom uploaded file for this slot will be removed from storage.`,
      confirmText: "Reset to Default",
      onConfirm: async () => {
        setBusySlot(slot.key);
        try {
          const fd = new FormData();
          fd.append("action", "reset");
          fd.append("slot", slot.key);
          const res = await fetch("/api/admin/site-media", {
            method: "POST",
            body: fd,
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.success) {
            onToast(data?.error || `Failed to reset ${slot.title}`);
            return;
          }
          setLastOptimized((prev) => {
            const next = { ...prev };
            delete next[slot.key];
            return next;
          });
          onUpdated(slot.key, data.url, `${slot.title} reset to studio default.`);
        } catch {
          onToast(`Network error resetting ${slot.title}`);
        } finally {
          setBusySlot(null);
        }
      },
    });
  };

  const renderSlotCard = (slot: SlotDefinition) => {
    const rawUrl = slot.getCurrentUrl(siteSettings);
    const resolvedSrc = imageUrl(rawUrl, 1200);
    const isCustom =
      Boolean(rawUrl) &&
      (rawUrl.startsWith("http://") || rawUrl.startsWith("https://"));
    const isBusy = busySlot === slot.key;
    const isDragging = draggingSlot === slot.key;

    return (
      <div
        key={slot.key}
        data-testid={`site-visual-card-${slot.key}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDraggingSlot(slot.key);
        }}
        onDragLeave={() => setDraggingSlot(null)}
        onDrop={(e) => {
          e.preventDefault();
          setDraggingSlot(null);
          const f = e.dataTransfer.files?.[0] || null;
          if (f && !isBusy) void handleUpload(slot, f);
        }}
        className={`bg-zinc-950/80 border rounded-2xl overflow-hidden flex flex-col justify-between transition-all ${
          isDragging
            ? "border-[#C5A059] ring-2 ring-[#C5A059]/30"
            : "border-white/10 hover:border-white/20"
        }`}
      >
        {/* Exact Aspect-Ratio Live Preview */}
        <div className="p-4 pb-0">
          <div
            className={`relative w-full ${slot.aspectClass} max-h-64 rounded-xl overflow-hidden bg-black border border-white/10`}
          >
            <Image
              src={resolvedSrc}
              alt={slot.title}
              fill
              sizes="(max-width: 768px) 100vw, 33vw"
              className="object-cover"
            />
            <div className="absolute top-3 left-3 flex items-center gap-2">
              <span
                className={`px-2.5 py-1 rounded-full font-sans text-[10px] uppercase tracking-wider font-semibold border backdrop-blur-md flex items-center gap-1.5 ${
                  isCustom
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    : "bg-black/70 text-white/70 border-white/15"
                }`}
              >
                {isCustom ? <CheckCircle2 size={11} /> : <ImageIcon size={11} />}
                <span>{isCustom ? "Custom Upload" : "Studio Default"}</span>
              </span>
            </div>
            {isBusy && (
              <div className="absolute inset-0 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center gap-2">
                <RefreshCw size={22} className="animate-spin text-[#C5A059]" />
                <span className="font-sans text-[10px] uppercase tracking-widest text-white/80">
                  Updating Live Site...
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Details & Controls */}
        <div className="p-5 flex flex-col gap-4 flex-1 justify-between">
          <div className="flex flex-col gap-1.5">
            <h4 className="font-serif text-xl text-white">{slot.title}</h4>
            <p className="font-sans text-xs text-white/55 leading-relaxed">
              {slot.placement}
            </p>
            <span className="font-mono text-[10px] text-white/35 pt-0.5">
              Recommended: {slot.recommendedSize}
            </span>
            {lastOptimized[slot.key] && (
              <span className="font-mono text-[10px] text-emerald-400 flex items-center gap-1 pt-0.5">
                <Sparkles size={11} />
                {lastOptimized[slot.key]}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 pt-3 border-t border-white/10">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => inputRefs.current[slot.key]?.click()}
              data-testid={`replace-visual-${slot.key}`}
              className="flex-1 min-h-[44px] bg-white text-black hover:bg-zinc-200 px-4 py-2.5 rounded-xl font-sans text-xs tracking-wider uppercase font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
            >
              <Upload size={14} />
              <span>Replace Photo</span>
            </button>

            {isCustom && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleReset(slot)}
                title="Reset to studio default image"
                aria-label={`Reset ${slot.title} to default`}
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white border border-white/15 transition-colors flex items-center justify-center cursor-pointer disabled:opacity-40"
              >
                <RotateCcw size={15} />
              </button>
            )}

            <input
              ref={(el) => {
                inputRefs.current[slot.key] = el;
              }}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(e) => void handleUpload(slot, e.target.files?.[0] || null)}
              className="hidden"
            />
          </div>
        </div>
      </div>
    );
  };

  const homeSlots = SITE_VISUAL_SLOTS.filter((s) => s.group === "homepage");
  const studioSlots = SITE_VISUAL_SLOTS.filter((s) => s.group === "studio");

  return (
    <div className="flex flex-col gap-12">
      {/* Helpful Client Note */}
      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="font-sans text-xs uppercase tracking-widest font-bold text-[#C5A059]">
            Live Page Banner Controls
          </span>
          <p className="font-sans text-xs text-white/60 leading-relaxed max-w-2xl">
            Drop or upload any photo onto a card below to update the live website immediately. Large phone or camera photos are automatically optimized to fast WebP, and you can reset any slot back to the studio default in one click.
          </p>
        </div>
      </div>

      {/* Group 1: Homepage */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex flex-col gap-0.5">
            <h3 className="font-serif text-2xl text-white">Homepage Visuals</h3>
            <span className="font-sans text-xs text-white/45">
              Appears on the front page (<code className="font-mono text-white/70">/</code>)
            </span>
          </div>
          <Link
            href="/"
            target="_blank"
            className="inline-flex items-center gap-1.5 text-xs font-sans uppercase tracking-widest text-white/60 hover:text-white border border-white/15 px-3.5 py-2 rounded-xl bg-white/5 transition-colors"
          >
            <span>View Homepage</span>
            <ExternalLink size={12} />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {homeSlots.map(renderSlotCard)}
        </div>
      </section>

      {/* Group 2: Studio Page */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex flex-col gap-0.5">
            <h3 className="font-serif text-2xl text-white">The Studio Page Visuals</h3>
            <span className="font-sans text-xs text-white/45">
              Appears on the studio showcase (<code className="font-mono text-white/70">/studio</code>)
            </span>
          </div>
          <Link
            href="/studio"
            target="_blank"
            className="inline-flex items-center gap-1.5 text-xs font-sans uppercase tracking-widest text-white/60 hover:text-white border border-white/15 px-3.5 py-2 rounded-xl bg-white/5 transition-colors"
          >
            <span>View Studio Page</span>
            <ExternalLink size={12} />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
          {studioSlots.map(renderSlotCard)}
        </div>
      </section>
    </div>
  );
}
