"use client";

import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect } from "react";
import { ArrowRight, X } from "lucide-react";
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

export default function GalleryClient({ artworks, categories, staticImages }: GalleryClientProps) {
  const [activeFilter, setActiveFilter] = useState("All");
  const [selectedImage, setSelectedImage] = useState<null | {
    id: string;
    src: string;
    title: string;
    category?: string;
    artist?: string;
  }>(null);

  // Dynamic CMS Category Filter Options or Static Defaults
  const filterOptions =
    categories.length > 0
      ? ["All", ...categories.map((c) => c.title)]
      : STATIC_FILTER_OPTIONS;

  const filtered = artworks.filter((a) => {
    if (activeFilter === "All") return true;

    // Check CMS dynamic category reference first
    if (a.categoryRef?.title) {
      return (
        a.categoryRef.title.toLowerCase() === activeFilter.toLowerCase() ||
        a.categoryRef.title.toLowerCase().includes(activeFilter.toLowerCase())
      );
    }

    // Fallback to style string
    if (a.style) {
      return (
        STYLE_LABELS[a.style]?.toLowerCase() === activeFilter.toLowerCase() ||
        a.style.toLowerCase() === activeFilter.toLowerCase() ||
        a.style.toLowerCase().includes(activeFilter.toLowerCase())
      );
    }

    return false;
  });

  // Body Scroll Lock during Lightbox
  useEffect(() => {
    if (selectedImage) {
      const scrollBarWidth = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = "hidden";
      document.body.style.paddingRight = `${scrollBarWidth}px`;
      document.documentElement.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
      document.body.style.paddingRight = "0px";
      document.documentElement.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
      document.body.style.paddingRight = "0px";
      document.documentElement.style.overflow = "unset";
    };
  }, [selectedImage]);

  return (
    <div className="flex flex-col gap-12 pt-28 md:pt-32 pb-24">
      <h1 className="sr-only">Art Heals Tattoo Gallery & Portfolio</h1>
      {/* Interactive Sticky Filter Bar */}
      <div className="sticky top-24 z-30 bg-black/85 backdrop-blur-xl border-y border-white/10 py-5 px-6">
        <div className="max-w-screen-2xl mx-auto flex items-center justify-center gap-3 md:gap-4 overflow-x-auto no-scrollbar py-1">
          {filterOptions.map((categoryTitle) => (
            <button
              key={categoryTitle}
              onClick={() => setActiveFilter(categoryTitle)}
              className={`font-sans text-[10px] tracking-[0.25em] uppercase px-5 py-2.5 rounded-full transition-all duration-300 whitespace-nowrap cursor-pointer border ${
                activeFilter === categoryTitle
                  ? "bg-white text-black font-bold border-white shadow-[0_0_15px_rgba(255,255,255,0.2)]"
                  : "bg-white/5 text-white/50 border-white/10 hover:text-white hover:border-white/30"
              }`}
            >
              {categoryTitle}
            </button>
          ))}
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

            const displayCategory = item.categoryRef?.title ?? (item.style ? (STYLE_LABELS[item.style] ?? item.style) : "Custom Work");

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
                  })
                }
                className="group relative aspect-[3/4] overflow-hidden border-b md:border-r border-white/5 cursor-pointer bg-zinc-950"
              >
                <Image
                  src={imgSrc}
                  alt={item.title}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 25vw"
                  className="object-cover grayscale hover:grayscale-0 transition-all duration-300 ease-out scale-[1.01] hover:scale-105"
                />

                {/* Luxury Hover Overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-all duration-250 ease-out p-8 flex flex-col justify-end gap-2 pro-glass">
                  <div className="flex items-center gap-2">
                    <span className="text-emerald-400 text-[9px] font-sans tracking-[0.3em] uppercase font-bold bg-emerald-950/60 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                      {displayCategory}
                    </span>
                  </div>
                  <h4 className="font-serif text-2xl text-white italic tracking-tight">{item.title}</h4>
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
        <div className="text-center py-32 text-white/30 font-sans text-xs tracking-widest uppercase border border-dashed border-white/10 rounded-2xl max-w-md mx-auto my-12">
          No works found in &ldquo;{activeFilter}&rdquo; category.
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

      {/* 🔍 LIGHTBOX MODAL: THE WHITE CUBE GALLERY */}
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
