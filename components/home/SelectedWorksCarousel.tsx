"use client";

import { useState, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import ArtworkLightbox, {
  type LightboxArtworkItem,
} from "@/components/ui/ArtworkLightbox";

export interface SelectedWorkCarouselItem extends LightboxArtworkItem {
  category: string;
}

interface SelectedWorksCarouselProps {
  works: SelectedWorkCarouselItem[];
  categories: string[];
}

export default function SelectedWorksCarousel({
  works,
  categories,
}: SelectedWorksCarouselProps) {
  const shouldReduceMotion = useReducedMotion();
  const trackRef = useRef<HTMLDivElement | null>(null);

  const [activeCategoryFilter, setActiveCategoryFilter] = useState("All");
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Zero-dead-tab filter bar: only display categories matching >= 1 piece
  const rawTabs =
    categories.length > 0
      ? categories
      : ["All", "Realism", "Neo-Traditional", "Fine Line", "Surrealism"];

  const filterTabs = rawTabs.filter((tab) => {
    if (tab === "All") return true;
    const filterLower = tab.toLowerCase();
    return works.some((item) => {
      const catLower = (item.category || "").toLowerCase();
      const titleLower = (item.title || "").toLowerCase();
      return catLower.includes(filterLower) || titleLower.includes(filterLower);
    });
  });

  const effectiveCategory = filterTabs.includes(activeCategoryFilter)
    ? activeCategoryFilter
    : "All";

  const displayedWorks = works.filter((item) => {
    if (effectiveCategory === "All") return true;
    const filterLower = effectiveCategory.toLowerCase();
    const catLower = (item.category || "").toLowerCase();
    const titleLower = (item.title || "").toLowerCase();
    return catLower.includes(filterLower) || titleLower.includes(filterLower);
  });

  const hasMultiple = displayedWorks.length > 1;
  const isDesktopCarousel = displayedWorks.length > 4;
  const maxDesktopStart = Math.max(0, displayedWorks.length - 4);
  const safeSlideIndex =
    activeSlideIndex < displayedWorks.length ? activeSlideIndex : 0;

  const pad = (n: number) => String(n).padStart(2, "0");

  const scrollTrackTo = (index: number) => {
    const track = trackRef.current;
    if (!track) return;
    const child = track.children[index] as HTMLElement | undefined;
    if (child) {
      track.scrollTo({
        left: child.offsetLeft - track.offsetLeft,
        behavior: shouldReduceMotion ? "auto" : "smooth",
      });
    }
  };

  const handleCategoryChange = (cat: string) => {
    setActiveCategoryFilter(cat);
    setActiveSlideIndex(0);
    if (trackRef.current) {
      trackRef.current.scrollTo({ left: 0, behavior: "auto" });
    }
  };

  const handleTrackScroll = () => {
    const track = trackRef.current;
    if (!track || displayedWorks.length <= 1) return;
    const firstChild = track.children[0] as HTMLElement | undefined;
    if (!firstChild) return;
    const style = window.getComputedStyle(track);
    const gap = Number.parseFloat(style.columnGap || style.gap || "16") || 16;
    const span = firstChild.offsetWidth + gap;
    if (span <= 0) return;
    const next = Math.max(
      0,
      Math.min(displayedWorks.length - 1, Math.round(track.scrollLeft / span))
    );
    if (next !== safeSlideIndex) setActiveSlideIndex(next);
  };

  const handleDesktopStep = (dir: -1 | 1) => {
    if (!isDesktopCarousel) return;
    const next = Math.max(0, Math.min(maxDesktopStart, safeSlideIndex + dir));
    setActiveSlideIndex(next);
    scrollTrackTo(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isDesktopCarousel) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      handleDesktopStep(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      handleDesktopStep(1);
    }
  };

  // Single unified DOM container: swipe carousel on mobile, static balanced grid (1-4) OR carousel (5+) on desktop
  const staticDesktopGridClass =
    displayedWorks.length === 4
      ? "md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-6 lg:gap-7 md:overflow-visible md:mx-0 md:px-0"
      : displayedWorks.length === 3
      ? "md:grid md:grid-cols-3 md:gap-7 md:overflow-visible md:mx-0 md:px-0"
      : displayedWorks.length === 2
      ? "md:grid md:grid-cols-2 md:gap-8 md:max-w-4xl md:mx-auto md:overflow-visible md:px-0"
      : "md:grid md:grid-cols-1 md:max-w-sm md:mx-auto md:overflow-visible md:px-0";

  const trackClassName = isDesktopCarousel
    ? "flex gap-4 md:gap-6 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-6 px-6 md:mx-0 md:px-0 pb-2"
    : hasMultiple
    ? `flex gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-6 px-6 pb-2 ${staticDesktopGridClass}`
    : `flex flex-col ${staticDesktopGridClass}`;

  const cardWidthClass = isDesktopCarousel
    ? "w-[78%] sm:w-[46%] md:w-[calc(33.333%-16px)] lg:w-[calc(25%-18px)] shrink-0 snap-start"
    : hasMultiple
    ? "w-[78%] sm:w-[54%] md:w-auto shrink-0 md:shrink snap-start"
    : "w-full";

  return (
    <section
      id="selected-works"
      aria-roledescription={isDesktopCarousel ? "carousel" : undefined}
      aria-label="Selected Tattoo Works"
      onKeyDown={handleKeyDown}
      className="bg-zinc-950 py-24 md:py-32 border-b border-white/5 overflow-hidden scroll-mt-12"
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-8 flex flex-col gap-10">
        {/* Permanent Section Header (Matches Masters & Healing Projects rhythm) */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/10">
          <div className="flex flex-col gap-3 max-w-xl">
            <span className="text-zinc-400 text-[10px] sm:text-xs font-semibold tracking-[0.4em] uppercase">
              Our Work
            </span>
            <h2 className="text-white text-4xl md:text-5xl lg:text-6xl font-serif font-light leading-tight">
              Selected <span className="italic">Works.</span>
            </h2>
            <p className="text-zinc-400 text-sm md:text-base font-light leading-relaxed">
              Curated pieces from our Kathmandu atelier. Filter by style or tap any tattoo for full resolution.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            {isDesktopCarousel && (
              <div className="hidden md:flex items-center gap-3 mr-1">
                <span className="font-mono text-xs tracking-widest text-zinc-400 tabular-nums">
                  <span className="text-white">{pad(safeSlideIndex + 1)}</span>
                  <span className="text-white/25 mx-1.5">/</span>
                  <span>{pad(displayedWorks.length)}</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeSlideIndex <= 0}
                    onClick={() => handleDesktopStep(-1)}
                    aria-label="Previous featured works"
                    className="w-11 h-11 rounded-full border border-white/20 bg-white/[0.03] hover:bg-white hover:text-black hover:border-white disabled:opacity-30 disabled:pointer-events-none text-white inline-flex items-center justify-center transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    disabled={safeSlideIndex >= maxDesktopStart}
                    onClick={() => handleDesktopStep(1)}
                    aria-label="Next featured works"
                    className="w-11 h-11 rounded-full border border-white/20 bg-white/[0.03] hover:bg-white hover:text-black hover:border-white disabled:opacity-30 disabled:pointer-events-none text-white inline-flex items-center justify-center transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
            )}

            <Link
              href="/gallery"
              className="group inline-flex items-center gap-3 border border-white/20 hover:border-white hover:bg-white hover:text-black px-5 py-3 min-h-[44px] font-sans text-[10px] tracking-[0.3em] uppercase text-white transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <span>Full Gallery</span>
              <ArrowRight
                size={13}
                className="group-hover:translate-x-0.5 transition-transform duration-200"
              />
            </Link>
          </div>
        </div>

        {/* Style Filter Pills */}
        {filterTabs.length > 1 && (
          <div
            role="group"
            aria-label="Filter featured works by tattoo style"
            className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-6 px-6 md:mx-0 md:px-0 md:flex-wrap"
          >
            {filterTabs.map((cat) => {
              const isActive =
                activeCategoryFilter === cat ||
                (cat === "All" && effectiveCategory === "All");
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => handleCategoryChange(cat)}
                  className={`font-sans text-[10px] tracking-[0.25em] uppercase px-5 py-2.5 min-h-[40px] rounded-full transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
                    isActive
                      ? "bg-white text-black font-bold border-white shadow-[0_0_15px_rgba(255,255,255,0.18)]"
                      : "bg-white/5 text-white/65 border-white/10 hover:text-white hover:border-white/30"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}

        {/* Unified Responsive Carousel / Grid Track */}
        {displayedWorks.length > 0 ? (
          <div className="flex flex-col gap-5">
            <div
              ref={trackRef}
              onScroll={handleTrackScroll}
              className={trackClassName}
            >
              {displayedWorks.map((item, idx) => (
                <div key={item.id} className={cardWidthClass}>
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    aria-label={`Inspect ${item.title} (${item.category}) in full size`}
                    className="group w-full text-left flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-4 focus-visible:ring-offset-zinc-950 h-full"
                  >
                    {/* Crisp Unobstructed Artwork Frame */}
                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-zinc-900 border border-white/10 mb-4">
                      <Image
                        src={item.src}
                        alt={item.title}
                        fill
                        sizes="(max-width: 768px) 80vw, (max-width: 1024px) 33vw, 25vw"
                        className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
                        loading="lazy"
                      />
                    </div>

                    {/* Always-Readable Editorial Caption (Zero hover hiding) */}
                    <div className="flex flex-col gap-2.5 flex-1 justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-block text-emerald-300 text-[9px] font-sans tracking-[0.26em] uppercase font-bold mb-1.5">
                            {item.category}
                          </span>
                          <h3 className="text-xl text-white font-serif tracking-wide italic leading-snug line-clamp-1">
                            {item.title}
                          </h3>
                        </div>
                        <ArrowRight
                          size={15}
                          className="text-white/40 group-hover:text-white group-hover:translate-x-0.5 transition-all duration-200 shrink-0 mt-1"
                        />
                      </div>

                      <div className="pt-2.5 border-t border-white/10 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                        <span className="truncate">
                          {item.artist ? `by ${item.artist}` : "Art Heals Atelier"}
                        </span>
                        <span className="text-white/55 group-hover:text-white transition-colors shrink-0">
                          Inspect
                        </span>
                      </div>
                    </div>
                  </button>
                </div>
              ))}
            </div>

            {/* Mobile Progress Dots & Slide Counter */}
            {hasMultiple && (
              <div className="flex md:hidden items-center justify-between gap-4 pt-1">
                <div className="flex items-center gap-2">
                  {displayedWorks.map((item, idx) => {
                    const isCurrent = idx === safeSlideIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveSlideIndex(idx);
                          scrollTrackTo(idx);
                        }}
                        aria-label={`View artwork ${idx + 1}: ${item.title}`}
                        aria-current={isCurrent ? "true" : undefined}
                        className="p-2 -m-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-full"
                      >
                        <span
                          className={`block h-1.5 rounded-full transition-all duration-250 ${
                            isCurrent ? "w-7 bg-white" : "w-1.5 bg-white/30"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <span className="font-mono text-[11px] tracking-widest text-zinc-400 tabular-nums">
                  {pad(safeSlideIndex + 1)} / {pad(displayedWorks.length)}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-20 text-white/45 font-sans text-xs uppercase tracking-widest border border-dashed border-white/10 rounded-2xl w-full max-w-md mx-auto my-4">
            No featured works found in &ldquo;{activeCategoryFilter}&rdquo; category.
          </div>
        )}
      </div>

      {/* Upgraded Fullscreen Lightbox with Prev/Next & Keyboard Navigation */}
      <ArtworkLightbox
        items={displayedWorks}
        activeIndex={lightboxIndex}
        onChangeIndex={setLightboxIndex}
      />
    </section>
  );
}
