"use client";

import { useState, useMemo, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Search,
  User,
  X,
} from "lucide-react";
import { imageUrl, type Artwork, type Category } from "@/lib/supabase/queries";
import ArtworkLightbox, {
  type LightboxArtworkItem,
} from "@/components/ui/ArtworkLightbox";

const GALLERY_PAGE_SIZE = 12;

const STATIC_FILTER_OPTIONS = [
  "All",
  "Fine-Art Realism",
  "Master-Spec Blackwork",
  "Sacred Geometry",
  "Bespoke Fine Line",
  "Custom Illustrative",
];

const STYLE_LABELS: Record<string, string> = {
  realism: "Fine-Art Realism",
  blackwork: "Master-Spec Blackwork",
  geometry: "Sacred Geometry",
  fineline: "Bespoke Fine Line",
  illustrative: "Custom Illustrative",
};

interface GalleryClientProps {
  artworks: Artwork[];
  categories: Category[];
  staticImages: Record<string, string>;
}

function artworkMatchesCategory(a: Artwork, categoryTitle: string): boolean {
  if (categoryTitle === "All") return true;
  const target = categoryTitle.toLowerCase();

  if (a.categoryRef?.title) {
    const cat = a.categoryRef.title.toLowerCase();
    return cat === target || cat.includes(target);
  }

  if (a.style) {
    const mapped = STYLE_LABELS[a.style]?.toLowerCase() || "";
    const styleLower = a.style.toLowerCase();
    return (
      mapped === target ||
      styleLower === target ||
      styleLower.includes(target)
    );
  }

  return false;
}

function normalizeArtistName(name: string): string {
  return name.replace(/^Master\s+/i, "").trim().toLowerCase();
}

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

export default function GalleryClient({
  artworks,
  categories,
  staticImages,
}: GalleryClientProps) {
  const shouldReduceMotion = useReducedMotion();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const archiveGridRef = useRef<HTMLElement | null>(null);

  const initialArtistParam = searchParams.get("artist") || "";
  const rawPageParam = searchParams.get("page") || "1";
  const parsedUrlPage = Number.parseInt(rawPageParam, 10);
  const urlPage =
    Number.isFinite(parsedUrlPage) && parsedUrlPage >= 1 ? parsedUrlPage : 1;

  const [activeFilter, setActiveFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [artistSelection, setArtistSelection] = useState<{
    param: string;
    value: string;
  }>({
    param: initialArtistParam,
    value: initialArtistParam || "All",
  });
  const [pageState, setPageState] = useState<{ urlParam: string; value: number }>({
    urlParam: rawPageParam,
    value: urlPage,
  });
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const activeArtist =
    artistSelection.param === initialArtistParam
      ? artistSelection.value
      : initialArtistParam || "All";

  const requestedPage =
    pageState.urlParam === rawPageParam ? pageState.value : urlPage;

  const updateUrlPage = (nextPage: number) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextPage <= 1) params.delete("page");
    else params.set("page", String(nextPage));
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const resetToFirstPage = () => {
    if (requestedPage !== 1) {
      setPageState({ urlParam: rawPageParam, value: 1 });
      updateUrlPage(1);
    }
  };

  const setActiveArtist = (value: string) => {
    setArtistSelection({ param: initialArtistParam, value });
    resetToFirstPage();
  };

  const handleStyleFilterChange = (categoryTitle: string) => {
    setActiveFilter(categoryTitle);
    resetToFirstPage();
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    resetToFirstPage();
  };

  // Distinct artists present in published artworks
  const artistOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of artworks) {
      const name = item.artist?.name?.trim();
      if (name) {
        const key = normalizeArtistName(name);
        if (!seen.has(key)) seen.set(key, name);
      }
    }
    return Array.from(seen.values());
  }, [artworks]);

  // Smart Sub-Header Style Tabs: hide 0-photo categories from public visitors so no dead tabs appear
  const filterOptions = useMemo(() => {
    const rawOptions =
      categories.length > 0
        ? ["All", ...categories.map((c) => c.title)]
        : STATIC_FILTER_OPTIONS;

    const nonEmpty = rawOptions.filter(
      (cat) => cat === "All" || artworks.some((a) => artworkMatchesCategory(a, cat))
    );
    return nonEmpty.length > 1 ? nonEmpty : rawOptions;
  }, [categories, artworks]);

  const effectiveStyleFilter = filterOptions.includes(activeFilter)
    ? activeFilter
    : "All";

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filtered = useMemo(() => {
    return artworks.filter((a) => {
      if (!artworkMatchesCategory(a, effectiveStyleFilter)) return false;

      if (activeArtist !== "All") {
        const targetNorm = normalizeArtistName(activeArtist);
        const itemNorm = normalizeArtistName(a.artist?.name || "");
        if (
          !itemNorm ||
          (itemNorm !== targetNorm && !itemNorm.includes(targetNorm))
        ) {
          return false;
        }
      }

      if (normalizedQuery) {
        const displayCat =
          a.categoryRef?.title ??
          (a.style ? (STYLE_LABELS[a.style] ?? a.style) : "");
        const haystack = `${a.title} ${displayCat} ${a.artist?.name || ""} ${
          a.description || ""
        }`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }

      return true;
    });
  }, [artworks, effectiveStyleFilter, activeArtist, normalizedQuery]);

  // Map all matching works for seamless Prev/Next browsing in Lightbox
  const lightboxItems: LightboxArtworkItem[] = useMemo(
    () =>
      filtered.map((item) => ({
        id: item._id,
        src: staticImages[item._id]
          ? staticImages[item._id]
          : imageUrl(item.image_url || item.image, 900),
        title: item.title,
        category:
          item.categoryRef?.title ??
          (item.style ? (STYLE_LABELS[item.style] ?? item.style) : "Custom Work"),
        artist: item.artist?.name,
        description: item.description,
      })),
    [filtered, staticImages]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / GALLERY_PAGE_SIZE));
  const currentPage = Math.max(1, Math.min(totalPages, requestedPage));
  const startIndex = (currentPage - 1) * GALLERY_PAGE_SIZE;
  const endIndex = Math.min(filtered.length, startIndex + GALLERY_PAGE_SIZE);
  const visibleItems = lightboxItems.slice(startIndex, endIndex);
  const paginationItems = buildPaginationItems(currentPage, totalPages);

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (clamped === currentPage) return;
    setPageState({ urlParam: rawPageParam, value: clamped });
    updateUrlPage(clamped);
    archiveGridRef.current?.scrollIntoView({
      behavior: shouldReduceMotion ? "auto" : "smooth",
      block: "start",
    });
  };

  const hasActiveFilters =
    effectiveStyleFilter !== "All" ||
    activeArtist !== "All" ||
    normalizedQuery.length > 0;

  return (
    <div className="flex flex-col gap-7 md:gap-10 pt-24 md:pt-36 pb-20 md:pb-24">
      {/* Editorial Gallery Header (Matches /artists & /healing-projects) */}
      <section className="max-w-screen-xl mx-auto px-4 sm:px-6 text-center flex flex-col gap-4 md:gap-5">
        <span className="font-sans text-[10px] tracking-[0.4em] uppercase text-white/45">
          Portfolio Archive
        </span>
        <h1 className="text-4xl sm:text-5xl md:text-7xl font-serif text-white leading-tight">
          The <span className="italic">Gallery.</span>
          <span className="sr-only">Art Heals Tattoo Gallery &amp; Portfolio</span>
        </h1>
        <p className="text-white/55 font-sans text-sm sm:text-base md:text-lg font-light leading-relaxed max-w-2xl mx-auto">
          Bespoke pieces crafted at Art Heals Kathmandu. Browse by style, artist, or search and tap any tattoo to swipe full resolution.
        </p>
      </section>

      {/* Filter & Search Bar (Scrolls cleanly on mobile; sticky on tablet/desktop) */}
      <div className="relative md:sticky md:top-24 z-30 bg-black/90 backdrop-blur-xl border-y border-white/10 py-3.5 md:py-4 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col gap-3 md:gap-3.5">
          {/* Row 1: Style Filter Pills */}
          <div className="flex items-center justify-start md:justify-center gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar py-0.5">
            {filterOptions.map((categoryTitle) => (
              <button
                key={categoryTitle}
                type="button"
                aria-pressed={effectiveStyleFilter === categoryTitle}
                onClick={() => handleStyleFilterChange(categoryTitle)}
                className={`font-sans text-[10px] tracking-[0.22em] sm:tracking-[0.25em] uppercase px-4 sm:px-5 py-2 sm:py-2.5 min-h-[40px] rounded-full transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
                  effectiveStyleFilter === categoryTitle
                    ? "bg-white text-black font-bold border-white shadow-[0_0_15px_rgba(255,255,255,0.2)]"
                    : "bg-white/5 text-white/60 border-white/10 hover:text-white hover:border-white/30"
                }`}
              >
                {categoryTitle}
              </button>
            ))}
          </div>

          {/* Row 2: Search Input + Artist Filter Pills */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 md:gap-3 pt-2.5 border-t border-white/10">
            {/* Search Input (16px on mobile avoids iOS Safari auto-zoom) */}
            <div className="relative w-full md:w-72 shrink-0">
              <Search
                size={14}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none"
              />
              <input
                type="text"
                aria-label="Search tattoos"
                placeholder="Search piece, style, or artist..."
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full min-h-[42px] md:min-h-[40px] bg-white/[0.04] border border-white/15 focus:border-white/45 rounded-full pl-10 pr-9 py-2 text-base sm:text-xs text-white placeholder:text-white/35 focus:outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => handleSearchChange("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/50 hover:text-white p-1 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Artist Filter Chips */}
            {(artistOptions.length > 0 || activeArtist !== "All") && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                <span className="font-mono text-[9px] uppercase tracking-widest text-white/40 flex items-center gap-1 shrink-0 mr-1">
                  <User size={11} /> Artist:
                </span>
                <button
                  type="button"
                  onClick={() => setActiveArtist("All")}
                  className={`font-sans text-[10px] tracking-widest uppercase px-3.5 py-1.5 min-h-[34px] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    activeArtist === "All"
                      ? "bg-[#C5A059]/20 text-[#E5C98B] border-[#C5A059]/45 font-semibold"
                      : "bg-transparent text-white/50 border-white/10 hover:text-white"
                  }`}
                >
                  All Artists
                </button>
                {artistOptions.map((artistName) => {
                  const isActive =
                    activeArtist !== "All" &&
                    normalizeArtistName(activeArtist) ===
                      normalizeArtistName(artistName);
                  return (
                    <button
                      key={artistName}
                      type="button"
                      onClick={() => setActiveArtist(artistName)}
                      className={`font-sans text-[10px] tracking-widest uppercase px-3.5 py-1.5 min-h-[34px] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                        isActive
                          ? "bg-[#C5A059]/20 text-[#E5C98B] border-[#C5A059]/45 font-semibold"
                          : "bg-transparent text-white/50 border-white/10 hover:text-white"
                      }`}
                    >
                      {artistName}
                    </button>
                  );
                })}
                {activeArtist !== "All" &&
                  !artistOptions.some(
                    (n) =>
                      normalizeArtistName(n) === normalizeArtistName(activeArtist)
                  ) && (
                    <button
                      type="button"
                      onClick={() => setActiveArtist("All")}
                      className="font-sans text-[10px] tracking-widest uppercase px-3.5 py-1.5 min-h-[34px] rounded-full bg-[#C5A059]/20 text-[#E5C98B] border border-[#C5A059]/45 font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{activeArtist}</span>
                      <X size={11} />
                    </button>
                  )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Paginated Archive Container */}
      <section
        ref={archiveGridRef}
        className="max-w-7xl mx-auto w-full px-4 sm:px-6 flex flex-col gap-5 sm:gap-8 scroll-mt-24 md:scroll-mt-44"
      >
        {/* Count + Swipe Hint + Reset Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 text-[11px] sm:text-xs font-mono text-white/50">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span>
              {filtered.length === 0
                ? "0 pieces found"
                : `Showing ${startIndex + 1}–${endIndex} of ${filtered.length} ${
                    filtered.length === 1 ? "piece" : "pieces"
                  }`}
            </span>
            {visibleItems.length > 0 && (
              <span className="sm:hidden text-white/35">
                &middot; Tap any photo to swipe
              </span>
            )}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setActiveFilter("All");
                setSearchQuery("");
                setArtistSelection({ param: initialArtistParam, value: "All" });
                resetToFirstPage();
              }}
              className="text-emerald-400 hover:text-emerald-300 underline underline-offset-4 cursor-pointer min-h-[32px]"
            >
              Reset all filters
            </button>
          )}
        </div>

        {/* Clean Responsive Portfolio Grid (2-col Mobile · 3-col Tablet · 4-col Desktop · 12 per page) */}
        {visibleItems.length > 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
            {visibleItems.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLightboxIndex(startIndex + idx)}
                aria-label={`Inspect ${item.title} (${item.category}) in full size`}
                className="group text-left flex flex-col bg-zinc-950 border border-white/10 hover:border-white/25 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                {/* Unobstructed Full-Color Artwork Frame */}
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-zinc-900">
                  <Image
                    src={item.src}
                    alt={item.title}
                    fill
                    sizes="(max-width: 640px) 48vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
                    className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
                    loading="lazy"
                  />
                </div>

                {/* Always-Visible Caption Footer (Compact on 2-col mobile, spacious on tablet/desktop) */}
                <div className="p-2.5 sm:p-4 lg:p-5 flex flex-col gap-2 sm:gap-2.5 flex-1 justify-between border-t border-white/10">
                  <div className="space-y-1 sm:space-y-1.5 min-w-0">
                    <span className="block truncate text-emerald-300 text-[8px] sm:text-[9px] font-sans tracking-[0.18em] sm:tracking-[0.26em] uppercase font-bold">
                      {item.category}
                    </span>
                    <h2 className="font-serif text-base sm:text-xl text-white italic leading-snug line-clamp-1">
                      {item.title}
                    </h2>
                  </div>

                  <div className="pt-2 sm:pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                    <span className="truncate">
                      {item.artist ?? "Art Heals"}
                    </span>
                    <span className="hidden sm:inline-flex items-center gap-1 text-white/60 group-hover:text-white transition-colors shrink-0">
                      <span>View</span>
                      <ArrowRight
                        size={11}
                        className="group-hover:translate-x-0.5 transition-transform"
                      />
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="text-center py-24 px-6 text-white/45 font-sans text-xs tracking-widest uppercase border border-dashed border-white/10 rounded-2xl max-w-md mx-auto my-4 flex flex-col items-center gap-4">
            <span>
              No works found
              {normalizedQuery ? ` matching "${searchQuery.trim()}"` : ""}
              {activeArtist !== "All" ? ` by ${activeArtist}` : ""}
              {effectiveStyleFilter !== "All"
                ? ` in "${effectiveStyleFilter}"`
                : ""}
              .
            </span>
            <button
              type="button"
              onClick={() => {
                setActiveFilter("All");
                setSearchQuery("");
                setArtistSelection({ param: initialArtistParam, value: "All" });
                resetToFirstPage();
              }}
              className="text-[#C5A059] hover:text-white underline underline-offset-4 cursor-pointer"
            >
              Show All Works
            </button>
          </div>
        )}

        {/* URL-Synced Ellipsis Pagination (Matches /artists & /healing-projects) */}
        {totalPages > 1 && (
          <nav
            aria-label="Gallery pages"
            className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-8 border-t border-white/10"
          >
            <span className="text-xs font-mono text-white/45 tabular-nums">
              Page {currentPage} of {totalPages}
            </span>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => handlePageChange(currentPage - 1)}
                className="min-h-[44px] px-4 rounded-xl border border-white/15 text-xs uppercase tracking-wider text-white/80 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:pointer-events-none inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ChevronLeft size={15} />
                <span>Prev</span>
              </button>

              {paginationItems.map((token) =>
                typeof token === "number" ? (
                  <button
                    key={token}
                    type="button"
                    aria-current={currentPage === token ? "page" : undefined}
                    onClick={() => handlePageChange(token)}
                    className={`min-h-[44px] min-w-[44px] px-3 rounded-xl text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                      currentPage === token
                        ? "bg-white text-black border-white"
                        : "bg-white/5 text-white/70 border-white/10 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    {token}
                  </button>
                ) : (
                  <span
                    key={token}
                    aria-hidden="true"
                    className="min-h-[44px] min-w-[32px] flex items-center justify-center text-xs font-mono text-white/35 select-none"
                  >
                    &hellip;
                  </span>
                )
              )}

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => handlePageChange(currentPage + 1)}
                className="min-h-[44px] px-4 rounded-xl border border-white/15 text-xs uppercase tracking-wider text-white/80 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:pointer-events-none inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight size={15} />
              </button>
            </div>
          </nav>
        )}
      </section>

      {/* End of Feed CTA */}
      <div className="text-center py-20 flex flex-col items-center gap-6 border-t border-white/5">
        <span className="font-sans text-[10px] tracking-[0.5em] uppercase text-white/35">
          Ready For Your Custom Piece?
        </span>
        <Link
          href="/inquire"
          className="bg-white text-black px-12 py-4 min-h-[48px] inline-flex items-center gap-3 rounded-full font-sans text-[10px] tracking-[0.4em] uppercase font-bold hover:bg-zinc-200 transition-colors cursor-pointer shadow-lg"
        >
          <span>Book a Session</span>
          <ArrowRight size={14} />
        </Link>
      </div>

      {/* Upgraded Fullscreen Lightbox with Prev/Next, Keyboard & Swipe */}
      <ArtworkLightbox
        items={lightboxItems}
        activeIndex={lightboxIndex}
        onChangeIndex={setLightboxIndex}
      />
    </div>
  );
}
