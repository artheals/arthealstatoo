"use client";

import { useState, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import ArtworkLightbox, {
  type LightboxArtworkItem,
} from "@/components/ui/ArtworkLightbox";

export interface SelectedWorkCarouselItem extends LightboxArtworkItem {
  category: string;
}

interface SelectedWorksCarouselProps {
  works: SelectedWorkCarouselItem[];
  categories: string[];
  isLoading?: boolean;
}

export default function SelectedWorksCarousel({
  works,
  categories,
  isLoading = false,
}: SelectedWorksCarouselProps) {
  const shouldReduceMotion = useReducedMotion();
  const mobileTrackRef = useRef<HTMLDivElement | null>(null);

  const [activeCategoryFilter, setActiveCategoryFilter] = useState("All");
  const [mobileIndex, setMobileIndex] = useState(0);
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

  const hasMultipleMobile = displayedWorks.length > 1;
  const safeMobileIndex =
    mobileIndex < displayedWorks.length ? mobileIndex : 0;

  const pad = (n: number) => String(n).padStart(2, "0");

  const handleCategoryChange = (cat: string) => {
    setActiveCategoryFilter(cat);
    setMobileIndex(0);
    if (mobileTrackRef.current) {
      mobileTrackRef.current.scrollTo({ left: 0, behavior: "auto" });
    }
  };

  const scrollMobileTo = (index: number) => {
    const track = mobileTrackRef.current;
    if (!track) return;
    const firstChild = track.children[0] as HTMLElement | undefined;
    if (!firstChild) return;
    const span = firstChild.offsetWidth + 16; // card width + gap-4
    track.scrollTo({
      left: index * span,
      behavior: shouldReduceMotion ? "auto" : "smooth",
    });
  };

  const handleMobileScroll = () => {
    const track = mobileTrackRef.current;
    if (!track || displayedWorks.length <= 1) return;
    if (typeof window !== "undefined" && window.innerWidth >= 768) return;
    const firstChild = track.children[0] as HTMLElement | undefined;
    if (!firstChild) return;
    const span = firstChild.offsetWidth + 16;
    if (span <= 0) return;
    const next = Math.max(
      0,
      Math.min(displayedWorks.length - 1, Math.round(track.scrollLeft / span))
    );
    if (next !== safeMobileIndex) setMobileIndex(next);
  };

  // Balanced multi-column desktop grid across 6, 9, 10, and 12 featured items (zero awkward orphan cards)
  const desktopGridClass =
    displayedWorks.length === 10
      ? "md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-5 lg:gap-6"
      : displayedWorks.length >= 11
      ? "md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 lg:gap-7"
      : displayedWorks.length === 4 || displayedWorks.length === 8
      ? "md:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-7"
      : "md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8";

  const desktopImageSizes =
    displayedWorks.length === 10
      ? "(max-width: 1024px) 50vw, (max-width: 1280px) 25vw, 20vw"
      : displayedWorks.length >= 11
      ? "(max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
      : displayedWorks.length === 4 || displayedWorks.length === 8
      ? "(max-width: 1024px) 50vw, 25vw"
      : "(max-width: 1024px) 50vw, 33vw";

  const renderCard = (item: SelectedWorkCarouselItem, idx: number, sizes: string) => (
    <button
      type="button"
      onClick={() => setLightboxIndex(idx)}
      aria-label={`Inspect ${item.title} (${item.category}) in full size`}
      className="group w-full text-left flex flex-col bg-black/50 border border-white/10 hover:border-white/25 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-4 focus-visible:ring-offset-zinc-950 h-full"
    >
      {/* Crisp Unobstructed Portrait Frame (No overlay text covering ink) */}
      <div className="relative aspect-[3/4] w-full shrink-0 overflow-hidden bg-zinc-900">
        <Image
          src={item.src}
          alt={item.title}
          fill
          sizes={sizes}
          className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
          loading="lazy"
        />
      </div>

      {/* Always-Readable Editorial Metadata */}
      <div className="p-4 sm:p-5 flex flex-col gap-2.5 flex-1 justify-between border-t border-white/10">
        <div className="flex items-start justify-between gap-3">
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

        <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-3 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
          <span className="truncate">
            {item.artist ? `by ${item.artist}` : "Art Heals Studio"}
          </span>
          <span className="text-white/55 group-hover:text-white transition-colors shrink-0">
            Inspect
          </span>
        </div>
      </div>
    </button>
  );

  return (
    <section
      id="selected-works"
      aria-label="Selected Tattoo Works"
      className="bg-zinc-950 py-24 md:py-32 border-b border-white/5 overflow-hidden scroll-mt-12"
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-8 flex flex-col gap-10">
        {/* Consistent Editorial Section Header (No Desktop Carousel Arrows) */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/10">
          <div className="flex flex-col gap-3 max-w-xl">
            <span className="text-zinc-400 text-[10px] sm:text-xs font-semibold tracking-[0.4em] uppercase">
              Our Work
            </span>
            <h2 className="text-white text-4xl md:text-5xl lg:text-6xl font-serif font-light leading-tight">
              Selected <span className="italic">Works.</span>
            </h2>
            <p className="text-zinc-400 text-sm md:text-base font-light leading-relaxed">
              Curated pieces from our Kathmandu studio. Filter by style or tap any tattoo for full resolution.
            </p>
          </div>

          <Link
            href="/gallery"
            className="group inline-flex items-center gap-3 border border-white/20 hover:border-white hover:bg-white hover:text-black px-5 py-3 min-h-[44px] font-sans text-[10px] tracking-[0.3em] uppercase text-white transition-colors duration-200 cursor-pointer self-start md:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <span>Full Gallery</span>
            <ArrowRight
              size={13}
              className="group-hover:translate-x-0.5 transition-transform duration-200"
            />
          </Link>
        </div>

        {/* Style Filter Pills (Zero-Dead-Tab Filtering) */}
        {!isLoading && filterTabs.length > 1 && (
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

        {/* Loading Skeleton (Prevents placeholder flash while live artworks fetch) */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="flex flex-col border border-white/10 bg-black/40 animate-pulse"
              >
                <div className="aspect-[3/4] w-full bg-white/[0.05]" />
                <div className="p-5 space-y-2.5 border-t border-white/10">
                  <div className="h-2.5 w-20 bg-white/[0.06] rounded" />
                  <div className="h-5 w-40 bg-white/[0.08] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : displayedWorks.length > 0 ? (
          <>
            {/* MOBILE VIEW (< md): Horizontal Touch-Swipe Peek Carousel */}
            <div
              className="md:hidden flex flex-col gap-5"
              role="region"
              aria-roledescription={hasMultipleMobile ? "carousel" : undefined}
              aria-label="Selected Works Mobile Carousel"
            >
              <div
                ref={mobileTrackRef}
                onScroll={handleMobileScroll}
                className={
                  hasMultipleMobile
                    ? "flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-pl-6 no-scrollbar -mx-6 px-6 pb-1"
                    : "flex flex-col"
                }
              >
                {displayedWorks.map((item, idx) => (
                  <div
                    key={item.id}
                    className={
                      hasMultipleMobile ? "w-[78%] shrink-0 snap-start" : "w-full"
                    }
                  >
                    {renderCard(item, idx, "82vw")}
                  </div>
                ))}
              </div>

              {hasMultipleMobile && (
                <div className="flex items-center justify-between gap-4 pt-1">
                  <div className="flex items-center gap-2">
                    {displayedWorks.map((item, idx) => {
                      const isCurrent = idx === safeMobileIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setMobileIndex(idx);
                            scrollMobileTo(idx);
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
                    {pad(safeMobileIndex + 1)} / {pad(displayedWorks.length)}
                  </span>
                </div>
              )}
            </div>

            {/* TABLET & DESKTOP VIEW (>= md): Clean Full-Width Showcase Grid (Zero Carousel) */}
            <motion.div
              key={effectiveCategory}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className={`hidden md:grid ${desktopGridClass}`}
            >
              {displayedWorks.map((item, idx) => (
                <div key={item.id} className="w-full h-full">
                  {renderCard(item, idx, desktopImageSizes)}
                </div>
              ))}
            </motion.div>

            {/* Bottom Archive Link (Matches Sanctuary Tier-3 Link Style) */}
            <div className="pt-4 flex justify-center">
              <Link
                href="/gallery"
                className="group inline-flex items-center gap-3 text-white/80 hover:text-white transition-colors duration-200 py-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <span className="font-sans text-[10px] tracking-[0.35em] uppercase font-bold">
                  Enter the Full Gallery Archive
                </span>
                <div className="w-7 h-[1px] bg-white/70 group-hover:w-12 group-hover:bg-white transition-all duration-250 ease-out" />
              </Link>
            </div>
          </>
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
