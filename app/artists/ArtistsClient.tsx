"use client";

import { useState, useMemo, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Search,
  X,
} from "lucide-react";
import { imageUrl, type Artist } from "@/lib/supabase/queries";

interface ArtistsClientProps {
  artists: Artist[];
  staticImages: Record<string, string>;
  staticOrigins: Record<string, string>;
}

const ARTISTS_PAGE_SIZE = 6;

function buildPaginationItems(
  currentPage: number,
  totalPages: number
): Array<number | "ellipsis-left" | "ellipsis-right"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const items: Array<number | "ellipsis-left" | "ellipsis-right"> = [1];
  const windowStart = Math.max(2, currentPage - 1);
  const windowEnd = Math.min(totalPages - 1, currentPage + 1);
  if (windowStart > 2) items.push("ellipsis-left");
  for (let p = windowStart; p <= windowEnd; p += 1) items.push(p);
  if (windowEnd < totalPages - 1) items.push("ellipsis-right");
  items.push(totalPages);
  return items;
}

export default function ArtistsClient({
  artists,
  staticImages,
  staticOrigins,
}: ArtistsClientProps) {
  const shouldReduceMotion = useReducedMotion();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rosterRef = useRef<HTMLElement | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const rawPageParam = searchParams.get("page") || "1";
  const parsedUrlPage = Number.parseInt(rawPageParam, 10);
  const urlPage = Number.isFinite(parsedUrlPage) && parsedUrlPage >= 1 ? parsedUrlPage : 1;

  const [pageState, setPageState] = useState<{ urlParam: string; value: number }>({
    urlParam: rawPageParam,
    value: urlPage,
  });
  const requestedPage = pageState.urlParam === rawPageParam ? pageState.value : urlPage;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const filteredArtists = useMemo(() => {
    if (!normalizedQuery) return artists;
    return artists.filter((a) => {
      const hay = `${a.name} ${a.specialty || ""} ${a.bio || ""}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [artists, normalizedQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredArtists.length / ARTISTS_PAGE_SIZE));
  const currentPage = Math.max(1, Math.min(totalPages, requestedPage));
  const startIndex = (currentPage - 1) * ARTISTS_PAGE_SIZE;
  const endIndex = Math.min(filteredArtists.length, startIndex + ARTISTS_PAGE_SIZE);
  const visibleArtists = filteredArtists.slice(startIndex, endIndex);
  const paginationItems = buildPaginationItems(currentPage, totalPages);

  const updateUrlPage = (nextPage: number) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextPage <= 1) params.delete("page");
    else params.set("page", String(nextPage));
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (clamped === currentPage) return;
    setPageState({ urlParam: rawPageParam, value: clamped });
    updateUrlPage(clamped);
    rosterRef.current?.scrollIntoView({
      behavior: shouldReduceMotion ? "auto" : "smooth",
      block: "start",
    });
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (currentPage !== 1) {
      setPageState({ urlParam: rawPageParam, value: 1 });
      updateUrlPage(1);
    }
  };

  const handleJumpToArtist = (artistId: string) => {
    const el = document.getElementById(`artist-${artistId}`);
    if (el) {
      el.scrollIntoView({
        behavior: shouldReduceMotion ? "auto" : "smooth",
        block: "start",
      });
    }
  };

  return (
    <div className="max-w-screen-xl mx-auto px-6 pt-28 md:pt-36 pb-16 md:pb-24 flex flex-col gap-16 md:gap-24">
      {/* Header */}
      <section className="text-center max-w-3xl mx-auto flex flex-col gap-6">
        <span className="font-sans text-[10px] tracking-[0.4em] uppercase text-zinc-400">
          Resident &amp; Guest Roster
        </span>
        <h1 className="text-5xl md:text-7xl font-serif text-white leading-tight">
          The <span className="italic">Artists.</span>
          <span className="sr-only">Fine Art Tattooist in Kathmandu — World-Class Artisans</span>
        </h1>
        <p className="text-zinc-400 font-sans text-base md:text-lg font-light leading-relaxed">
          Get to know the artists behind the ink. Explore each resident&apos;s signature style, view their work, or book directly with your preferred master.
        </p>

        {/* Quick Search Bar (appears automatically when studio roster reaches 7+ artists) */}
        {artists.length >= 7 && (
          <div className="mt-1 max-w-md w-full mx-auto relative">
            <Search
              size={15}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none"
            />
            <input
              type="search"
              aria-label="Search artists by name or tattoo style"
              placeholder="Search artist name or specialty..."
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full min-h-[44px] bg-zinc-950 border border-white/15 rounded-full pl-11 pr-10 py-2.5 text-sm font-sans text-white placeholder:text-zinc-500 outline-none focus:border-white/40 transition-colors"
            />
            {isSearching && (
              <button
                type="button"
                aria-label="Clear artist search"
                onClick={() => handleSearchChange("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}

        {/* Quick Jump Pills (shown when 3+ artists on current page) */}
        {visibleArtists.length >= 3 && (
          <nav
            aria-label="Jump to artist profile"
            className="mt-2 flex flex-wrap items-center justify-center gap-2"
          >
            {visibleArtists.map((artist) => (
              <button
                key={artist._id}
                type="button"
                onClick={() => handleJumpToArtist(artist._id)}
                className="font-sans text-[10px] tracking-[0.25em] uppercase px-4 py-2 min-h-[38px] rounded-full bg-white/[0.04] hover:bg-white hover:text-black text-white/75 border border-white/15 hover:border-white transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                {artist.name}
              </button>
            ))}
          </nav>
        )}
      </section>

      {/* Roster Profiles */}
      <section ref={rosterRef} className="flex flex-col gap-20 lg:gap-32 scroll-mt-28">
        {visibleArtists.length === 0 ? (
          <div className="py-16 px-6 text-center border border-dashed border-white/15 flex flex-col items-center gap-4">
            <p className="font-sans text-sm text-zinc-400">
              No artists matched &ldquo;{searchQuery}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => handleSearchChange("")}
              className="font-sans text-[10px] tracking-[0.35em] uppercase text-white underline underline-offset-4 hover:text-zinc-300 cursor-pointer py-2"
            >
              Show All Artists
            </button>
          </div>
        ) : (
          visibleArtists.map((artist, i) => {
            const imgSrc = staticImages[artist._id]
              ? staticImages[artist._id]
              : imageUrl(artist.avatar_url || artist.avatar, 900);

            const origin = staticOrigins[artist._id] ?? "Kathmandu Residency";
            const instagramHref = artist.instagram
              ? /^https?:\/\//i.test(artist.instagram)
                ? artist.instagram
                : `https://instagram.com/${artist.instagram.replace(/^@/, "")}`
              : null;

            return (
              <motion.article
                id={`artist-${artist._id}`}
                key={artist._id}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: Math.min(i * 0.06, 0.2), ease: [0.16, 1, 0.3, 1] }}
                className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center scroll-mt-28 border-b border-white/10 pb-16 lg:pb-24 last:border-b-0 last:pb-0"
              >
                <div
                  className={`relative aspect-[4/5] lg:aspect-square overflow-hidden bg-zinc-950 border border-white/10 ${
                    i % 2 !== 0 ? "lg:order-2" : ""
                  }`}
                >
                  <Image
                    src={imgSrc}
                    alt={`${artist.name} — ${artist.specialty}`}
                    fill
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    className="object-cover md:grayscale hover:grayscale-0 transition-all duration-300 ease-out"
                  />
                </div>

                <div
                  className={`flex flex-col gap-6 lg:gap-7 ${i % 2 !== 0 ? "lg:order-1" : ""}`}
                >
                  <div className="flex flex-col gap-2">
                    <span className="font-sans text-[10px] tracking-[0.35em] uppercase text-zinc-400">
                      {origin} &bull; {artist.specialty}
                    </span>
                    <h2 className="text-4xl md:text-5xl lg:text-6xl font-serif text-white leading-tight">
                      {artist.name}
                    </h2>
                  </div>

                  {artist.bio && (
                    <p className="text-zinc-300/80 text-base lg:text-lg font-light leading-relaxed border-l border-white/15 pl-4 md:pl-8 italic">
                      {artist.bio}
                    </p>
                  )}

                  {instagramHref && artist.instagram && (
                    <a
                      href={instagramHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="self-start inline-flex items-center gap-2 font-sans text-[10px] tracking-[0.35em] uppercase text-zinc-400 hover:text-white transition-colors py-1 cursor-pointer"
                    >
                      <span>{artist.instagram}</span>
                      <ExternalLink size={12} />
                    </a>
                  )}

                  {/* Dual Conversion Actions */}
                  <div className="flex flex-wrap items-center gap-4 pt-2">
                    <Link
                      href={`/inquire?artist=${encodeURIComponent(artist.name)}`}
                      className="group inline-flex items-center justify-center gap-3 bg-white text-black hover:bg-zinc-200 px-7 py-3.5 min-h-[46px] font-sans text-[10px] tracking-[0.3em] uppercase font-bold transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <span>Book with {artist.name}</span>
                      <ArrowRight
                        size={13}
                        className="group-hover:translate-x-0.5 transition-transform duration-200"
                      />
                    </Link>

                    <Link
                      href={`/gallery?artist=${encodeURIComponent(artist.name)}`}
                      className="inline-flex items-center justify-center border border-white/25 hover:border-white hover:bg-white/10 text-white px-6 py-3.5 min-h-[46px] font-sans text-[10px] tracking-[0.3em] uppercase transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                    >
                      View Portfolio
                    </Link>
                  </div>
                </div>
              </motion.article>
            );
          })
        )}

        {/* Numbered Pagination Bar (activates automatically at 7+ artists) */}
        {totalPages > 1 && (
          <nav
            aria-label="Artists pagination"
            className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4"
          >
            <span className="font-mono text-[11px] tracking-widest uppercase text-zinc-500 tabular-nums">
              Showing {startIndex + 1}–{endIndex} of {filteredArtists.length} &middot; Page {currentPage} of {totalPages}
            </span>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => handlePageChange(currentPage - 1)}
                aria-label="Previous page"
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] border border-white/15 bg-white/[0.03] text-white hover:border-white hover:bg-white hover:text-black disabled:opacity-30 disabled:pointer-events-none font-sans text-[10px] tracking-[0.25em] uppercase transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <ChevronLeft size={14} />
                <span className="hidden sm:inline">Prev</span>
              </button>

              {paginationItems.map((item) => {
                if (item === "ellipsis-left" || item === "ellipsis-right") {
                  return (
                    <span
                      key={item}
                      aria-hidden="true"
                      className="w-9 h-11 inline-flex items-center justify-center font-mono text-xs text-zinc-500"
                    >
                      &hellip;
                    </span>
                  );
                }
                const isCurrent = item === currentPage;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => handlePageChange(item)}
                    aria-label={`Page ${item}`}
                    aria-current={isCurrent ? "page" : undefined}
                    className={`min-w-[44px] min-h-[44px] px-3 border font-mono text-xs tabular-nums transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
                      isCurrent
                        ? "bg-white text-black border-white font-bold"
                        : "bg-white/[0.03] text-white/75 border-white/15 hover:border-white/50 hover:text-white"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => handlePageChange(currentPage + 1)}
                aria-label="Next page"
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] border border-white/15 bg-white/[0.03] text-white hover:border-white hover:bg-white hover:text-black disabled:opacity-30 disabled:pointer-events-none font-sans text-[10px] tracking-[0.25em] uppercase transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}
