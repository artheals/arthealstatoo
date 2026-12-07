"use client";

import { useState, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { imageUrl, type HealingProject } from "@/lib/supabase/queries";
import { STATIC_HEALING_PROJECTS } from "@/lib/healing-content";

interface HealingStoriesCarouselProps {
  stories: HealingProject[];
  customEditorialCoverUrl?: string | null;
}

export default function HealingStoriesCarousel({
  stories,
  customEditorialCoverUrl,
}: HealingStoriesCarouselProps) {
  const shouldReduceMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);

  const mobileTrackRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const items =
    stories.length > 0 ? stories.slice(0, 6) : STATIC_HEALING_PROJECTS.slice(0, 1);

  const safeIndex = activeIndex < items.length ? activeIndex : 0;
  const activeStory = items[safeIndex];
  const hasMultiple = items.length > 1;

  const getCoverSrc = (story: HealingProject, idx: number) => {
    if (idx === 0 && customEditorialCoverUrl) {
      return imageUrl(customEditorialCoverUrl, 1200);
    }
    return imageUrl(
      story.cover_image_url || story.coverImage || "/images/healing-projects-editorial.png",
      1200
    );
  };

  const getStoryHref = (story: HealingProject) =>
    story.slug?.current
      ? `/healing-projects/${story.slug.current}`
      : "/healing-projects";

  const scrollMobileTo = (index: number) => {
    const track = mobileTrackRef.current;
    if (!track) return;
    const child = track.children[index] as HTMLElement | undefined;
    if (child) {
      track.scrollTo({
        left: child.offsetLeft - track.offsetLeft,
        behavior: shouldReduceMotion ? "auto" : "smooth",
      });
    }
  };

  const goToIndex = (nextIdx: number) => {
    if (!hasMultiple) return;
    const wrapped = (nextIdx + items.length) % items.length;
    setDirection(wrapped >= safeIndex ? 1 : -1);
    setActiveIndex(wrapped);
    scrollMobileTo(wrapped);
  };

  const handlePrev = () => {
    if (!hasMultiple) return;
    const prevIdx = (safeIndex - 1 + items.length) % items.length;
    setDirection(-1);
    setActiveIndex(prevIdx);
    scrollMobileTo(prevIdx);
  };

  const handleNext = () => {
    if (!hasMultiple) return;
    const nextIdx = (safeIndex + 1) % items.length;
    setDirection(1);
    setActiveIndex(nextIdx);
    scrollMobileTo(nextIdx);
  };

  const handleMobileScroll = () => {
    const track = mobileTrackRef.current;
    if (!track || items.length <= 1) return;
    const firstChild = track.children[0] as HTMLElement | undefined;
    if (!firstChild) return;
    const slideSpan = firstChild.offsetWidth + 16; // card width + gap-4
    if (slideSpan <= 0) return;
    const next = Math.round(track.scrollLeft / slideSpan);
    const clamped = Math.max(0, Math.min(items.length - 1, next));
    if (clamped !== safeIndex) {
      setActiveIndex(clamped);
    }
  };

  const handleDesktopTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleDesktopTouchEnd = (e: React.TouchEvent) => {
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

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!hasMultiple) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      handlePrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      handleNext();
    }
  };

  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <section
      aria-roledescription={hasMultiple ? "carousel" : undefined}
      aria-label="Healing Projects Stories"
      onKeyDown={handleKeyDown}
      className="bg-black py-24 md:py-32 border-b border-white/5 overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-8 flex flex-col gap-10 md:gap-12">
        {/* Permanent Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/10">
          <div className="flex flex-col gap-3 max-w-xl">
            <span className="font-sans text-[10px] sm:text-xs font-semibold tracking-[0.4em] uppercase text-zinc-400">
              The Atelier Journal
            </span>
            <h2 className="font-serif text-4xl md:text-5xl lg:text-6xl font-light text-white leading-tight">
              Healing <span className="italic">Projects.</span>
            </h2>
            <p className="font-sans text-sm md:text-base text-zinc-400 font-light leading-relaxed">
              Stories of scar transformations, memorials, and the people behind the ink.
            </p>
          </div>

          {/* Right Controls: Slide Counter + Prev/Next Arrows + All Stories Link */}
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            {hasMultiple && (
              <div className="hidden md:flex items-center gap-3 mr-1">
                <span className="font-mono text-xs tracking-widest text-zinc-400 tabular-nums">
                  <span className="text-white">{pad(safeIndex + 1)}</span>
                  <span className="text-white/25 mx-1.5">/</span>
                  <span>{pad(items.length)}</span>
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous healing story"
                    className="w-11 h-11 rounded-full border border-white/20 bg-white/[0.03] hover:bg-white hover:text-black hover:border-white text-white inline-flex items-center justify-center transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next healing story"
                    className="w-11 h-11 rounded-full border border-white/20 bg-white/[0.03] hover:bg-white hover:text-black hover:border-white text-white inline-flex items-center justify-center transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
            )}

            <Link
              href="/healing-projects"
              className="group inline-flex items-center gap-3 border border-white/20 hover:border-white hover:bg-white hover:text-black px-5 py-3 min-h-[44px] font-sans text-[10px] tracking-[0.3em] uppercase text-white transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <span>All Stories</span>
              <ArrowRight
                size={13}
                className="group-hover:translate-x-0.5 transition-transform duration-200"
              />
            </Link>
          </div>
        </div>

        {/* MOBILE VIEW (< md): Scroll-Snap Peek Carousel (or single full card) */}
        <div className="md:hidden flex flex-col gap-5">
          <div
            ref={mobileTrackRef}
            onScroll={handleMobileScroll}
            className={
              hasMultiple
                ? "flex gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-6 px-6 pb-1"
                : "flex flex-col"
            }
          >
            {items.map((story, idx) => {
              const href = getStoryHref(story);
              const src = getCoverSrc(story, idx);
              return (
                <article
                  key={story._id}
                  className={`border border-white/10 bg-zinc-950/70 overflow-hidden flex flex-col ${
                    hasMultiple ? "w-[86%] shrink-0 snap-start" : "w-full"
                  }`}
                >
                  <Link
                    href={href}
                    className="relative aspect-[16/10] w-full overflow-hidden bg-black block cursor-pointer"
                  >
                    <Image
                      src={src}
                      alt={story.title}
                      fill
                      sizes="90vw"
                      loading="lazy"
                      className="object-cover"
                    />
                  </Link>

                  <div className="p-6 flex flex-col gap-3.5 flex-1 justify-between">
                    <div className="flex flex-col gap-2.5">
                      {story.subtitle && (
                        <span className="font-sans text-[10px] tracking-[0.3em] uppercase text-zinc-400">
                          {story.subtitle}
                        </span>
                      )}
                      <h3 className="font-serif text-2xl italic text-white leading-snug">
                        <Link href={href} className="hover:text-zinc-300 transition-colors">
                          {story.title}
                        </Link>
                      </h3>
                      {story.excerpt && (
                        <p className="font-sans text-sm text-zinc-400 font-light leading-relaxed line-clamp-3">
                          {story.excerpt}
                        </p>
                      )}
                    </div>

                    <Link
                      href={href}
                      className="group inline-flex items-center gap-4 text-white hover:text-zinc-300 transition-colors pt-2 min-h-[44px] self-start cursor-pointer"
                    >
                      <span className="font-sans text-[10px] tracking-[0.35em] uppercase font-bold">
                        Read the Story
                      </span>
                      <div className="w-7 h-[1px] bg-white group-hover:w-12 transition-all duration-200" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Mobile Dots & Counter */}
          {hasMultiple && (
            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-2">
                {items.map((story, idx) => {
                  const isCurrent = idx === safeIndex;
                  return (
                    <button
                      key={story._id}
                      type="button"
                      onClick={() => goToIndex(idx)}
                      aria-label={`View story ${idx + 1}: ${story.title}`}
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
                {pad(safeIndex + 1)} / {pad(items.length)}
              </span>
            </div>
          )}
        </div>

        {/* TABLET & DESKTOP VIEW (>= md): Luxury Photo-Left · Story-Right Editorial Split Carousel */}
        <div
          className="hidden md:flex flex-col gap-6"
          onTouchStart={handleDesktopTouchStart}
          onTouchEnd={handleDesktopTouchEnd}
        >
          <div
            aria-live="polite"
            className="border border-white/10 bg-zinc-950/60 overflow-hidden"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.article
                key={activeStory._id}
                initial={
                  shouldReduceMotion
                    ? false
                    : { opacity: 0, x: direction * 24 }
                }
                animate={{ opacity: 1, x: 0 }}
                exit={
                  shouldReduceMotion
                    ? undefined
                    : { opacity: 0, x: direction * -24 }
                }
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="grid grid-cols-12 min-h-[440px] lg:min-h-[500px]"
              >
                {/* Left: Cover Photography (Z-Pattern opposite of The Sanctuary) */}
                <Link
                  href={getStoryHref(activeStory)}
                  className="col-span-6 lg:col-span-7 relative overflow-hidden bg-black group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/70"
                >
                  <Image
                    src={getCoverSrc(activeStory, safeIndex)}
                    alt={activeStory.title}
                    fill
                    sizes="(max-width: 1024px) 50vw, 58vw"
                    loading="lazy"
                    className="object-cover object-center group-hover:scale-[1.03] transition-transform duration-500 ease-out"
                  />
                  <div className="absolute inset-0 bg-gradient-to-l from-zinc-950/75 via-black/15 to-transparent pointer-events-none" />
                </Link>

                {/* Right: Story Editorial Copy */}
                <div className="col-span-6 lg:col-span-5 flex flex-col justify-center px-8 lg:px-12 xl:px-14 py-12">
                  {activeStory.subtitle && (
                    <span className="font-sans text-[10px] tracking-[0.35em] uppercase text-zinc-400 mb-5 block font-medium">
                      {activeStory.subtitle}
                    </span>
                  )}

                  <h3 className="font-serif text-3xl lg:text-4xl font-light italic text-white leading-[1.12] mb-6">
                    <Link
                      href={getStoryHref(activeStory)}
                      className="hover:text-zinc-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
                    >
                      {activeStory.title}
                    </Link>
                  </h3>

                  {activeStory.excerpt && (
                    <p className="font-sans text-sm md:text-base text-zinc-400 leading-relaxed mb-9 font-light line-clamp-4">
                      {activeStory.excerpt}
                    </p>
                  )}

                  <Link
                    href={getStoryHref(activeStory)}
                    className="group inline-flex items-center gap-5 text-white hover:text-zinc-300 transition-colors duration-200 self-start py-2 min-h-[44px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                  >
                    <span className="font-sans text-[10px] tracking-[0.4em] uppercase font-bold">
                      Read the Story
                    </span>
                    <div className="w-8 h-[1px] bg-white group-hover:w-16 transition-all duration-250 ease-out" />
                  </Link>
                </div>
              </motion.article>
            </AnimatePresence>
          </div>

          {/* Clickable Story Index Strip (2-4 stories) or Pill Progress Dots (5-6 stories) */}
          {hasMultiple && items.length <= 4 && (
            <div
              className="grid gap-4"
              style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
            >
              {items.map((story, idx) => {
                const isCurrent = idx === safeIndex;
                return (
                  <button
                    key={story._id}
                    type="button"
                    onClick={() => goToIndex(idx)}
                    aria-current={isCurrent ? "true" : undefined}
                    className={`text-left pt-4 pb-2 border-t-2 transition-colors duration-200 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                      isCurrent
                        ? "border-white text-white"
                        : "border-white/15 text-zinc-500 hover:border-white/40 hover:text-zinc-200"
                    }`}
                  >
                    <span className="font-mono text-[10px] tracking-widest block mb-1 opacity-75">
                      {pad(idx + 1)}
                    </span>
                    <span className="font-serif text-base italic line-clamp-1 block">
                      {story.title}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {hasMultiple && items.length >= 5 && (
            <div className="flex items-center justify-center gap-2 pt-1">
              {items.map((story, idx) => {
                const isCurrent = idx === safeIndex;
                return (
                  <button
                    key={story._id}
                    type="button"
                    onClick={() => goToIndex(idx)}
                    aria-label={`View story ${idx + 1}: ${story.title}`}
                    aria-current={isCurrent ? "true" : undefined}
                    className="p-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-full"
                  >
                    <span
                      className={`block h-1.5 rounded-full transition-all duration-250 ${
                        isCurrent ? "w-9 bg-white" : "w-2 bg-white/30 hover:bg-white/60"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
