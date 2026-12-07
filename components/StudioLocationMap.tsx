"use client";

import { useState } from "react";
import { ExternalLink, MapPin, MousePointerClick } from "lucide-react";
import type { SiteSettings } from "@/lib/supabase/queries";

export const DEFAULT_STUDIO_MAPS_URL =
  "https://www.google.com/maps/dir//Art+Heals.+Tattoo+and+Gallery,+Thamel+Bhagwati+Marg,+Kathmandu+44600,+Nepal/@27.7147954,85.3113644,17z";

export const DEFAULT_STUDIO_EMBED_SRC =
  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3532.0805!2d85.3113644!3d27.7147954!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x39eb196ba72e8781%3A0xf99aa98b83f6a0b5!2sArt%20Heals.%20Tattoo%20and%20Gallery!5e0!3m2!1sen!2snp!4v1712025600000!5m2!1sen!2snp";

export function resolveStudioMapsUrl(settings?: SiteSettings | null): string {
  const candidate = settings?.googleMapsUrl?.trim();
  if (candidate && (candidate.startsWith("https://") || candidate.startsWith("http://"))) {
    return candidate;
  }
  return DEFAULT_STUDIO_MAPS_URL;
}

export function resolveStudioEmbedUrl(settings?: SiteSettings | null): string {
  const candidate = settings?.googleMapsUrl?.trim();
  if (candidate && candidate.startsWith("https://www.google.com/maps/embed")) {
    return candidate;
  }
  return DEFAULT_STUDIO_EMBED_SRC;
}

interface StudioLocationMapProps {
  settings?: SiteSettings | null;
  className?: string;
  showFloatingDirections?: boolean;
  title?: string;
}

export default function StudioLocationMap({
  settings,
  className = "h-[360px] md:h-[460px]",
  showFloatingDirections = true,
  title = "Art Heals Tattoo Studio Location — Thamel, Kathmandu",
}: StudioLocationMapProps) {
  const [isInteractive, setIsInteractive] = useState(false);

  const embedSrc = resolveStudioEmbedUrl(settings);
  const mapsUrl = resolveStudioMapsUrl(settings);
  const addressLabel = settings?.address || "Thamel, Bhagwati Marg, Kathmandu";

  return (
    <div
      className={`relative w-full overflow-hidden bg-zinc-950 select-none ${className}`}
      onMouseLeave={() => setIsInteractive(false)}
    >
      <iframe
        title={title}
        src={embedSrc}
        width="100%"
        height="100%"
        style={{
          border: 0,
          filter: "grayscale(1) invert(0.92) contrast(1.15)",
        }}
        allowFullScreen
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        className={`w-full h-full transition-opacity duration-300 ${
          isInteractive ? "opacity-100 pointer-events-auto" : "opacity-90 pointer-events-none"
        }`}
      />

      {/* Subtle architectural vignette */}
      <div className="absolute inset-0 pointer-events-none ring-1 ring-inset ring-white/10" />

      {/* Scroll-safe click/tap activation overlay (prevents scroll hijacking on mobile & trackpad) */}
      {!isInteractive && (
        <button
          type="button"
          onClick={() => setIsInteractive(true)}
          aria-label="Activate interactive map zoom and pan"
          className="absolute inset-0 z-10 w-full h-full bg-transparent cursor-pointer flex items-end justify-start p-4 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/70"
        >
          <span className="inline-flex items-center gap-2 bg-black/80 backdrop-blur-md border border-white/20 text-white/85 group-hover:text-white group-hover:border-white/40 px-3.5 py-2 rounded-full font-sans text-[10px] tracking-[0.25em] uppercase transition-colors shadow-lg">
            <MousePointerClick size={12} className="text-emerald-400" />
            <span>Tap to Explore Map</span>
          </span>
        </button>
      )}

      {/* Compact Pin Label + Direct Google Maps Link */}
      {showFloatingDirections && (
        <div className="absolute top-3.5 left-3.5 right-3.5 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="inline-flex items-center gap-2 bg-black/80 backdrop-blur-md border border-white/15 px-3 py-1.5 rounded-full max-w-[70%]">
            <MapPin size={12} className="text-emerald-400 shrink-0" />
            <span className="font-sans text-[10px] tracking-wider text-white/85 truncate">
              {addressLabel}
            </span>
          </div>

          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="pointer-events-auto inline-flex items-center gap-1.5 bg-white text-black hover:bg-zinc-200 px-3.5 py-2 min-h-[36px] rounded-full font-sans text-[10px] tracking-[0.2em] uppercase font-bold transition-colors shadow-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span>Open Maps</span>
            <ExternalLink size={11} />
          </a>
        </div>
      )}
    </div>
  );
}
