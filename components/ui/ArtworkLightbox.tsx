"use client";

import { useEffect, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, X } from "lucide-react";

export interface LightboxArtworkItem {
  id: string | number;
  src: string;
  title: string;
  category?: string;
  artist?: string;
  description?: string;
}

interface ArtworkLightboxProps {
  items: LightboxArtworkItem[];
  activeIndex: number | null;
  onChangeIndex: (nextIndex: number | null) => void;
}

export default function ArtworkLightbox({
  items,
  activeIndex,
  onChangeIndex,
}: ArtworkLightboxProps) {
  const shouldReduceMotion = useReducedMotion();
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const isOpen =
    activeIndex !== null && activeIndex >= 0 && activeIndex < items.length;
  const currentItem = isOpen ? items[activeIndex] : null;
  const hasMultiple = items.length > 1;

  const pad = (n: number) => String(n).padStart(2, "0");

  // Body scroll lock & keyboard navigation (Escape, ArrowLeft, ArrowRight)
  useEffect(() => {
    if (!isOpen || activeIndex === null) return;

    const scrollBarWidth =
      window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    document.body.style.paddingRight = `${scrollBarWidth}px`;
    document.documentElement.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onChangeIndex(null);
      } else if (e.key === "ArrowLeft" && items.length > 1) {
        e.preventDefault();
        onChangeIndex((activeIndex - 1 + items.length) % items.length);
      } else if (e.key === "ArrowRight" && items.length > 1) {
        e.preventDefault();
        onChangeIndex((activeIndex + 1) % items.length);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "unset";
      document.body.style.paddingRight = "0px";
      document.documentElement.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, activeIndex, items.length, onChangeIndex]);

  const handlePrev = () => {
    if (!hasMultiple || activeIndex === null) return;
    onChangeIndex((activeIndex - 1 + items.length) % items.length);
  };

  const handleNext = () => {
    if (!hasMultiple || activeIndex === null) return;
    onChangeIndex((activeIndex + 1) % items.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || !hasMultiple) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) handleNext();
      else handlePrev();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && currentItem && activeIndex !== null && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={currentItem.title}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-between bg-black/95 backdrop-blur-3xl px-4 sm:px-6 py-5 md:py-8"
          onClick={() => onChangeIndex(null)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {/* Top Bar */}
          <div
            className="w-full max-w-6xl flex justify-between items-center gap-4 z-[110]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-emerald-400" />
              <span className="font-sans text-[10px] tracking-[0.35em] uppercase text-white/65">
                Art Heals Portfolio
              </span>
              {hasMultiple && (
                <span className="font-mono text-xs tracking-widest text-zinc-400 tabular-nums pl-2 border-l border-white/15">
                  <span className="text-white">{pad(activeIndex + 1)}</span>
                  <span className="text-white/30 mx-1">/</span>
                  <span>{pad(items.length)}</span>
                </span>
              )}
            </div>

            <button
              type="button"
              aria-label="Close exhibition view"
              className="text-white/75 hover:text-white transition-colors cursor-pointer p-2.5 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full hover:bg-white/10 border border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              onClick={() => onChangeIndex(null)}
            >
              <X size={20} strokeWidth={1.5} />
            </button>
          </div>

          {/* Center Image Stage with Prev / Next Controls */}
          <div
            className="relative w-full max-w-6xl flex-1 flex items-center justify-center my-4"
            onClick={(e) => e.stopPropagation()}
          >
            {hasMultiple && (
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous artwork"
                className="hidden sm:inline-flex absolute left-0 md:left-2 z-[115] w-12 h-12 rounded-full border border-white/20 bg-black/75 hover:bg-white hover:text-black hover:border-white text-white items-center justify-center transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <ChevronLeft size={20} />
              </button>
            )}

            <motion.div
              key={currentItem.id}
              initial={shouldReduceMotion ? false : { scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.22 }}
              className="relative w-full max-w-4xl flex items-center justify-center px-0 sm:px-16 cursor-default"
            >
              <Image
                src={currentItem.src}
                alt={currentItem.title}
                width={1200}
                height={1600}
                className="max-w-full max-h-[60vh] md:max-h-[64vh] w-auto h-auto object-contain shadow-[0_0_60px_rgba(0,0,0,0.9)] border border-white/10"
                priority
              />
            </motion.div>

            {hasMultiple && (
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next artwork"
                className="hidden sm:inline-flex absolute right-0 md:right-2 z-[115] w-12 h-12 rounded-full border border-white/20 bg-black/75 hover:bg-white hover:text-black hover:border-white text-white items-center justify-center transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <ChevronRight size={20} />
              </button>
            )}
          </div>

          {/* Bottom Exhibition Bar */}
          <motion.div
            initial={shouldReduceMotion ? false : { y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.22 }}
            className="w-full max-w-6xl bg-zinc-950/90 border border-white/15 p-4 sm:p-5 md:p-7 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 z-[110] backdrop-blur-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center flex-wrap gap-2.5">
                <span className="text-emerald-300 font-sans text-[9px] tracking-[0.3em] uppercase font-bold bg-emerald-950/70 border border-emerald-500/30 px-3 py-1 rounded-full">
                  {currentItem.category || "Custom Atelier Piece"}
                </span>
                {currentItem.artist && (
                  <Link
                    href={`/gallery?artist=${encodeURIComponent(currentItem.artist)}`}
                    onClick={() => onChangeIndex(null)}
                    className="text-zinc-400 hover:text-white font-sans text-xs transition-colors"
                  >
                    Artist: <span className="text-white underline underline-offset-4 decoration-white/25">{currentItem.artist}</span>
                  </Link>
                )}
              </div>
              <h3 className="font-serif text-xl sm:text-2xl md:text-3xl text-white font-normal leading-snug">
                {currentItem.title}
              </h3>
              {currentItem.description && (
                <p className="font-sans text-xs md:text-sm text-zinc-400 font-light leading-relaxed max-w-2xl line-clamp-2 mt-0.5">
                  {currentItem.description}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2.5 w-full md:w-auto shrink-0">
              {/* Compact mobile Prev/Next buttons */}
              {hasMultiple && (
                <div className="flex sm:hidden items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous artwork"
                    className="w-11 h-11 rounded-xl border border-white/20 bg-white/5 text-white inline-flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next artwork"
                    className="w-11 h-11 rounded-xl border border-white/20 bg-white/5 text-white inline-flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              )}

              <Link
                href="/inquire"
                onClick={() => onChangeIndex(null)}
                className="flex-1 md:flex-none bg-white text-black px-6 md:px-8 py-3.5 min-h-[46px] rounded-xl font-sans text-xs tracking-widest uppercase font-bold hover:bg-zinc-200 transition-colors flex items-center justify-center gap-2.5 shadow-lg cursor-pointer whitespace-nowrap"
              >
                <span>Inquire About This Style</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
