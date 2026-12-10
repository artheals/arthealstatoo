"use client";

import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, X, User } from "lucide-react";
import { imageUrl, type Artwork, type Category } from "@/lib/supabase/queries";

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
    return mapped === target || styleLower === target || styleLower.includes(target);
  }

  return false;
}

function normalizeArtistName(name: string): string {
  return name.replace(/^Master\s+/i, "").trim().toLowerCase();
}

export default function GalleryClient({
  artworks,
  categories,
  staticImages,
}: GalleryClientProps) {
  const searchParams = useSearchParams();
  const initialArtistParam = searchParams.get("artist") || "";

  const [activeFilter, setActiveFilter] = useState("All");
  const [artistSelection, setArtistSelection] = useState<{
    param: string;
    value: string;
  }>({
    param: initialArtistParam,
    value: initialArtistParam || "All",
  });
  const activeArtist =
    artistSelection.param === initialArtistParam
      ? artistSelection.value
      : initialArtistParam || "All";
  const setActiveArtist = (value: string) => {
    setArtistSelection({ param: initialArtistParam, value });
  };
  const [selectedImage, setSelectedImage] = useState<null | {
    id: string;
    src: string;
    title: string;
    category?: string;
    artist?: string;
    description?: string;
  }>(null);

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

  const effectiveStyleFilter = filterOptions.includes(activeFilter) ? activeFilter : "All";

  const filtered = useMemo(() => {
    return artworks.filter((a) => {
      if (!artworkMatchesCategory(a, effectiveStyleFilter)) return false;
      if (activeArtist !== "All") {
        const targetNorm = normalizeArtistName(activeArtist);
        const itemNorm = normalizeArtistName(a.artist?.name || "");
        if (!itemNorm || (itemNorm !== targetNorm && !itemNorm.includes(targetNorm))) {
          return false;
        }
      }
      return true;
    });
  }, [artworks, effectiveStyleFilter, activeArtist]);

  // Body Scroll Lock & Escape Key during Lightbox
  useEffect(() => {
    if (!selectedImage) return;
    const scrollBarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    document.body.style.paddingRight = `${scrollBarWidth}px`;
    document.documentElement.style.overflow = "hidden";

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedImage(null);
    };
    window.addEventListener("keydown", handleKey);

    return () => {
      document.body.style.overflow = "unset";
      document.body.style.paddingRight = "0px";
      document.documentElement.style.overflow = "unset";
      window.removeEventListener("keydown", handleKey);
    };
  }, [selectedImage]);

  return (
    <div className="flex flex-col gap-10 pt-28 md:pt-36 pb-24">
      {/* Editorial Gallery Header (Matches /artists, /studio, /aftercare) */}
      <section className="max-w-screen-xl mx-auto px-6 text-center flex flex-col gap-5">
        <span className="font-sans text-[10px] tracking-[0.4em] uppercase text-white/40">
          Portfolio Archive
        </span>
        <h1 className="text-5xl md:text-7xl font-serif text-white leading-tight">
          The <span className="italic">Gallery.</span>
          <span className="sr-only">Art Heals Tattoo Gallery &amp; Portfolio</span>
        </h1>
        <p className="text-white/55 font-sans text-base md:text-lg font-light leading-relaxed max-w-2xl mx-auto">
          Bespoke pieces crafted at Art Heals Kathmandu. Browse by style or resident artist and tap any work for a closer look.
        </p>
      </section>

      {/* Interactive Sticky Sub-Header Filter Bar */}
      <div className="sticky top-24 z-30 bg-black/85 backdrop-blur-xl border-y border-white/10 py-4 px-6">
        <div className="max-w-screen-2xl mx-auto flex flex-col gap-3">
          {/* Style Filter Row */}
          <div className="flex items-center justify-start md:justify-center gap-2.5 md:gap-3 overflow-x-auto no-scrollbar py-0.5">
            {filterOptions.map((categoryTitle) => (
              <button
                key={categoryTitle}
                type="button"
                onClick={() => setActiveFilter(categoryTitle)}
                className={`font-sans text-[10px] tracking-[0.25em] uppercase px-5 py-2.5 rounded-full transition-all duration-300 whitespace-nowrap cursor-pointer border ${
                  effectiveStyleFilter === categoryTitle
                    ? "bg-white text-black font-bold border-white shadow-[0_0_15px_rgba(255,255,255,0.2)]"
                    : "bg-white/5 text-white/50 border-white/10 hover:text-white hover:border-white/30"
                }`}
              >
                {categoryTitle}
              </button>
            ))}
          </div>

          {/* Secondary Artist Filter Row (shown whenever artist attribution exists or ?artist= is active) */}
          {(artistOptions.length > 0 || activeArtist !== "All") && (
            <div className="flex items-center justify-start md:justify-center gap-2 overflow-x-auto no-scrollbar pt-1 border-t border-white/5">
              <span className="font-mono text-[9px] uppercase tracking-widest text-white/35 flex items-center gap-1 shrink-0 mr-1">
                <User size={11} /> Artist:
              </span>
              <button
                type="button"
                onClick={() => setActiveArtist("All")}
                className={`font-sans text-[10px] tracking-widest uppercase px-3 py-1 rounded-full transition-colors whitespace-nowrap cursor-pointer border ${
                  activeArtist === "All"
                    ? "bg-[#C5A059]/20 text-[#C5A059] border-[#C5A059]/40 font-semibold"
                    : "bg-transparent text-white/45 border-white/10 hover:text-white"
                }`}
              >
                All Artists
              </button>
              {artistOptions.map((artistName) => {
                const isActive =
                  activeArtist !== "All" &&
                  normalizeArtistName(activeArtist) === normalizeArtistName(artistName);
                return (
                  <button
                    key={artistName}
                    type="button"
                    onClick={() => setActiveArtist(artistName)}
                    className={`font-sans text-[10px] tracking-widest uppercase px-3 py-1 rounded-full transition-colors whitespace-nowrap cursor-pointer border ${
                      isActive
                        ? "bg-[#C5A059]/20 text-[#C5A059] border-[#C5A059]/40 font-semibold"
                        : "bg-transparent text-white/45 border-white/10 hover:text-white"
                    }`}
                  >
                    {artistName}
                  </button>
                );
              })}
              {activeArtist !== "All" &&
                !artistOptions.some(
                  (n) => normalizeArtistName(n) === normalizeArtistName(activeArtist)
                ) && (
                  <button
                    type="button"
                    onClick={() => setActiveArtist("All")}
                    className="font-sans text-[10px] tracking-widest uppercase px-3 py-1 rounded-full bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/40 font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <span>{activeArtist}</span>
                    <X size={10} />
                  </button>
                )}
            </div>
          )}
        </div>
      </div>

      {/* Grid Archive */}
      <motion.section
        layout
        initial="hidden"
        animate="visible"
        variants={{
          hidden: { opacity: 0 },
          visible: { opacity: 1, transition: { staggerChildren: 0.08 } },
        }}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 w-full"
      >
        <AnimatePresence mode="popLayout">
          {filtered.map((item) => {
            const imgSrc = staticImages[item._id]
              ? staticImages[item._id]
              : imageUrl(item.image_url || item.image, 900);

            const displayCategory =
              item.categoryRef?.title ??
              (item.style ? (STYLE_LABELS[item.style] ?? item.style) : "Custom Work");

            return (
              <motion.div
                layout
                key={item._id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.4 }}
                onClick={() =>
                  setSelectedImage({
                    id: item._id,
                    src: imgSrc,
                    title: item.title,
                    category: displayCategory,
                    artist: item.artist?.name,
                    description: item.description,
                  })
                }
                className="group relative aspect-[3/4] overflow-hidden border-b md:border-r border-white/5 cursor-pointer bg-zinc-950"
              >
                <Image
                  src={imgSrc}
                  alt={item.title}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 25vw"
                  className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
                />

                {/* Clean Bottom Scrim Caption (no blur over artwork) */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity duration-250 ease-out p-6 md:p-8 flex flex-col justify-end gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-emerald-400 text-[9px] font-sans tracking-[0.3em] uppercase font-bold bg-emerald-950/60 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                      {displayCategory}
                    </span>
                  </div>
                  <h4 className="font-serif text-2xl text-white italic tracking-tight">
                    {item.title}
                  </h4>
                  <span className="font-sans text-[10px] tracking-widest uppercase text-white/50">
                    {item.artist?.name ?? "Art Heals Atelier"}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </motion.section>

      {filtered.length === 0 && (
        <div className="text-center py-24 px-6 text-white/40 font-sans text-xs tracking-widest uppercase border border-dashed border-white/10 rounded-2xl max-w-md mx-auto my-8 flex flex-col items-center gap-4">
          <span>
            No works found for{" "}
            {activeArtist !== "All" ? `${activeArtist}` : ""}
            {activeArtist !== "All" && effectiveStyleFilter !== "All" ? " in " : ""}
            {effectiveStyleFilter !== "All" ? `"${effectiveStyleFilter}"` : ""}.
          </span>
          <button
            type="button"
            onClick={() => {
              setActiveFilter("All");
              setActiveArtist("All");
            }}
            className="text-[#C5A059] hover:text-white underline cursor-pointer"
          >
            Show All Works
          </button>
        </div>
      )}

      {/* End of Feed */}
      <div className="text-center py-24 flex flex-col items-center gap-6 border-t border-white/5">
        <span className="font-sans text-[10px] tracking-[0.5em] uppercase text-white/30">
          That&apos;s Our Work
        </span>
        <Link
          href="/inquire"
          className="bg-white text-black px-12 py-5 rounded-full font-sans text-[10px] tracking-[0.4em] uppercase font-bold hover:scale-105 transition-transform cursor-pointer shadow-lg"
        >
          Book a Session
        </Link>
      </div>

      {/* Lightbox Modal */}
      <AnimatePresence>
        {selectedImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-[100] flex flex-col items-center justify-between bg-black/95 backdrop-blur-3xl px-6 py-6 md:py-10"
            onClick={() => setSelectedImage(null)}
          >
            {/* Top Bar */}
            <div
              className="w-full max-w-6xl flex justify-between items-center z-[110]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-sans text-[9px] tracking-[0.4em] uppercase text-white/50">
                  Art Heals Portfolio
                </span>
              </div>

              <button
                type="button"
                aria-label="Close exhibition view"
                className="text-white/60 hover:text-white transition-colors cursor-pointer p-2 rounded-full hover:bg-white/10 border border-white/10"
                onClick={() => setSelectedImage(null)}
                title="Close exhibition view"
              >
                <X size={24} strokeWidth={1.5} />
              </button>
            </div>

            {/* High-Resolution Raw Image Container */}
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="relative w-full max-w-5xl flex-1 flex items-center justify-center my-4 cursor-default"
              onClick={(e) => e.stopPropagation()}
            >
              <Image
                src={selectedImage.src}
                alt={selectedImage.title}
                width={1200}
                height={1600}
                className="max-w-full max-h-[65vh] w-auto h-auto object-contain shadow-[0_0_60px_rgba(0,0,0,0.9)] border border-white/10"
                priority
              />
            </motion.div>

            {/* Bottom Exhibition Bar */}
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.15 }}
              className="w-full max-w-6xl bg-zinc-950/90 border border-white/15 p-5 md:p-8 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 z-[110] backdrop-blur-xl shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-emerald-400 font-sans text-[9px] tracking-[0.3em] uppercase font-bold bg-emerald-950/60 border border-emerald-500/30 px-3 py-1 rounded-full">
                    {selectedImage.category || "Custom Atelier Piece"}
                  </span>
                  {selectedImage.artist && (
                    <span className="text-white/40 font-sans text-[9px] tracking-[0.2em] uppercase">
                      &bull; {selectedImage.artist}
                    </span>
                  )}
                </div>
                <h3 className="font-serif text-2xl md:text-3xl text-white font-normal">
                  {selectedImage.title}
                </h3>
                {selectedImage.description && (
                  <p className="font-sans text-xs md:text-sm text-zinc-400 font-light leading-relaxed max-w-2xl mt-0.5">
                    {selectedImage.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-4 w-full md:w-auto">
                <Link
                  href="/inquire"
                  onClick={() => setSelectedImage(null)}
                  className="w-full md:w-auto bg-white text-black px-8 py-4 rounded-xl font-sans text-xs tracking-widest uppercase font-bold hover:bg-zinc-200 transition-all flex items-center justify-center gap-3 shadow-lg hover:scale-[1.02] cursor-pointer"
                >
                  <span>Inquire About This Style</span>
                  <ArrowRight size={14} />
                </Link>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
