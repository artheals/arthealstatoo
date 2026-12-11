"use client";

import { useState, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";

export interface HomeMasterItem {
  id: string;
  name: string;
  role: string;
  image: string;
  specs: {
    focus: string;
    status: string;
  };
}

interface MastersCarouselProps {
  masters: HomeMasterItem[];
}

export default function MastersCarousel({ masters }: MastersCarouselProps) {
  const shouldReduceMotion = useReducedMotion();
  const [mobileIndex, setMobileIndex] = useState(0);
  const [desktopIndex, setDesktopIndex] = useState(0);

  const mobileTrackRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const hasMultipleMobile = masters.length > 1;
  const isDesktopCarousel = masters.length > 4;
  const maxDesktopStart = Math.max(0, masters.length - 4);

  const safeMobileIdx = mobileIndex < masters.length ? mobileIndex : 0;
  const safeDesktopIdx = Math.max(0, Math.min(maxDesktopStart, desktopIndex));

  const pad = (n: number) => String(n).padStart(2, "0");

  const scrollTrackTo = (
    ref: React.RefObject<HTMLDivElement | null>,
    index: number
  ) => {
    const track = ref.current;
    if (!track) return;
    const firstChild = track.children[0] as HTMLElement | undefined;
    if (!firstChild) return;
    const span = firstChild.offsetWidth + 16;
    track.scrollTo({
      left: index * span,
      behavior: shouldReduceMotion ? "auto" : "smooth",
    });
  };

  const handleMobileScroll = () => {
    const track = mobileTrackRef.current;
    if (!track || masters.length <= 1) return;
    const firstChild = track.children[0] as HTMLElement | undefined;
    if (!firstChild) return;
    const span = firstChild.offsetWidth + 16; // card width + gap-4
    if (span <= 0) return;
    const next = Math.max(0, Math.min(masters.length - 1, Math.round(track.scrollLeft / span)));
    if (next !== safeMobileIdx) setMobileIndex(next);
  };

  const handleDesktopStep = (dir: -1 | 1) => {
    setDesktopIndex((prev) => {
      const clampedPrev = Math.max(0, Math.min(maxDesktopStart, prev));
      return Math.max(0, Math.min(maxDesktopStart, clampedPrev + dir));
    });
  };

  const handleDesktopTouchStart = (e: React.TouchEvent) => {
    if (!isDesktopCarousel) return;
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleDesktopTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || !isDesktopCarousel) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) handleDesktopStep(1);
      else handleDesktopStep(-1);
    }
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

  const staticGridCols =
    masters.length === 4
      ? "md:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-7"
      : masters.length === 2
      ? "md:grid-cols-2 max-w-4xl mx-auto gap-10 w-full"
      : masters.length === 1
      ? "md:grid-cols-1 max-w-sm mx-auto w-full"
      : "md:grid-cols-3 gap-8";

  const renderCard = (master: HomeMasterItem) => (
    <Link
      href={`/gallery?artist=${encodeURIComponent(master.name)}`}
      className="group flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-4 focus-visible:ring-offset-black h-full"
    >
      {/* Portrait Container */}
      <div className="relative aspect-[3/4] overflow-hidden bg-zinc-950 border border-white/10 mb-5">
        <Image
          src={master.image}
          fill
          alt={`${master.name} — ${master.specs.focus}`}
          sizes="(max-width: 768px) 80vw, (max-width: 1024px) 33vw, 25vw"
          className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none" />
      </div>

      {/* Master Details */}
      <div className="flex flex-col space-y-4 flex-1 justify-between">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h3 className="text-2xl text-white font-serif tracking-wide mb-1 group-hover:text-white">
              {master.name}
            </h3>
            <p className="text-[10px] text-zinc-400 uppercase tracking-[0.28em] font-medium">
              {master.role}
            </p>
          </div>
          <ArrowRight
            size={16}
            className="text-white/40 group-hover:text-white group-hover:translate-x-1 transition-all duration-200 shrink-0"
          />
        </div>

        {/* Spec Strip */}
        <div className="pt-4 border-t border-white/10 grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-[9px] text-zinc-500 uppercase tracking-widest font-mono">
              Specialty
            </span>
            <p className="text-white/85 text-[11px] font-sans tracking-tight uppercase leading-snug line-clamp-2">
              {master.specs.focus}
            </p>
          </div>
          <div className="flex flex-col gap-1 text-right">
            <span className="text-[9px] text-zinc-500 uppercase tracking-widest font-mono">
              Booking
            </span>
            <div className="flex items-center gap-2 justify-end">
              <p className="text-white/85 text-[10px] uppercase tracking-widest leading-none">
                {master.specs.status}
              </p>
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  master.specs.status.includes("Available")
                    ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
                    : "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]"
                }`}
              />
            </div>
          </div>
        </div>
      </div>
    </Link>
  );

  return (
    <section
      aria-roledescription={isDesktopCarousel ? "carousel" : undefined}
      aria-label="Resident Tattoo Artists"
      onKeyDown={handleKeyDown}
      className="bg-black py-24 md:py-32 border-b border-white/5 overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-8 flex flex-col gap-12">
        {/* Permanent Section Header (Matches Healing Projects rhythm) */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/10">
          <div className="flex flex-col gap-3 max-w-xl">
            <span className="text-zinc-400 text-[10px] sm:text-xs font-semibold tracking-[0.4em] uppercase">
              Our Artists
            </span>
            <h2 className="text-white text-4xl md:text-5xl lg:text-6xl font-serif font-light leading-tight">
              Meet the <span className="italic">Masters.</span>
            </h2>
            <p className="text-zinc-400 text-sm md:text-base font-light leading-relaxed">
              Different styles, same obsession with precision. Select an artist to browse their portfolio.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            {isDesktopCarousel && (
              <div className="hidden md:flex items-center gap-3 mr-1">
                <span className="font-mono text-xs tracking-widest text-zinc-400 tabular-nums">
                  <span className="text-white">{pad(safeDesktopIdx + 1)}</span>
                  <span className="text-white/25 mx-1.5">/</span>
                  <span>{pad(masters.length)}</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeDesktopIdx <= 0}
                    onClick={() => handleDesktopStep(-1)}
                    aria-label="Previous artists"
                    className="w-11 h-11 rounded-full border border-white/20 bg-white/[0.03] hover:bg-white hover:text-black hover:border-white disabled:opacity-30 disabled:pointer-events-none text-white inline-flex items-center justify-center transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    disabled={safeDesktopIdx >= maxDesktopStart}
                    onClick={() => handleDesktopStep(1)}
                    aria-label="Next artists"
                    className="w-11 h-11 rounded-full border border-white/20 bg-white/[0.03] hover:bg-white hover:text-black hover:border-white disabled:opacity-30 disabled:pointer-events-none text-white inline-flex items-center justify-center transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
            )}

            <Link
              href="/artists"
              className="group inline-flex items-center gap-3 border border-white/20 hover:border-white hover:bg-white hover:text-black px-5 py-3 min-h-[44px] font-sans text-[10px] tracking-[0.3em] uppercase text-white transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <span>All Artist Bios</span>
              <ArrowRight
                size={13}
                className="group-hover:translate-x-0.5 transition-transform duration-200"
              />
            </Link>
          </div>
        </div>

        {/* MOBILE VIEW (< md): Scroll-Snap Horizontal Peek Carousel */}
        <div className="md:hidden flex flex-col gap-5">
          <div
            ref={mobileTrackRef}
            onScroll={handleMobileScroll}
            className={
              hasMultipleMobile
                ? "flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-pl-6 no-scrollbar -mx-6 px-6 pb-1"
                : "flex flex-col"
            }
          >
            {masters.map((master) => (
              <div
                key={master.id}
                className={hasMultipleMobile ? "w-[78%] shrink-0 snap-start" : "w-full"}
              >
                {renderCard(master)}
              </div>
            ))}
          </div>

          {hasMultipleMobile && (
            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-2">
                {masters.map((master, idx) => {
                  const isCurrent = idx === safeMobileIdx;
                  return (
                    <button
                      key={master.id}
                      type="button"
                      onClick={() => {
                        setMobileIndex(idx);
                        scrollTrackTo(mobileTrackRef, idx);
                      }}
                      aria-label={`View artist ${idx + 1}: ${master.name}`}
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
                {pad(safeMobileIdx + 1)} / {pad(masters.length)}
              </span>
            </div>
          )}
        </div>

        {/* TABLET & DESKTOP VIEW (>= md): Balanced Single Row (1-4) OR Zero-Drift GPU Carousel (5+) */}
        {isDesktopCarousel ? (
          <div
            className="hidden md:block overflow-hidden pb-2"
            onTouchStart={handleDesktopTouchStart}
            onTouchEnd={handleDesktopTouchEnd}
          >
            <div
              style={{ "--slide-idx": safeDesktopIdx } as React.CSSProperties}
              className={`flex gap-6 ${
                shouldReduceMotion ? "" : "transition-transform duration-300 ease-out"
              } md:[transform:translate3d(calc(var(--slide-idx)*-1*((100%+24px)/3)),0,0)] lg:[transform:translate3d(calc(var(--slide-idx)*-1*((100%+24px)/4)),0,0)]`}
            >
              {masters.map((master) => (
                <div
                  key={master.id}
                  className="md:w-[calc((100%-48px)/3)] lg:w-[calc((100%-72px)/4)] shrink-0"
                >
                  {renderCard(master)}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <motion.div
            initial={shouldReduceMotion ? false : "hidden"}
            whileInView="visible"
            variants={{
              hidden: { opacity: 0 },
              visible: {
                opacity: 1,
                transition: { staggerChildren: 0.06 },
              },
            }}
            viewport={{ once: true, margin: "-80px" }}
            className={`hidden md:grid ${staticGridCols}`}
          >
            {masters.map((master) => (
              <motion.div
                key={master.id}
                variants={{
                  hidden: { opacity: 0, y: 20 },
                  visible: { opacity: 1, y: 0 },
                }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              >
                {renderCard(master)}
              </motion.div>
            ))}
          </motion.div>
        )}
      </div>
    </section>
  );
}
