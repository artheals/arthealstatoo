"use client";

import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import { useState, useEffect } from "react";
import {
  getFeaturedArtwork,
  getAllArtwork,
  getAllArtists,
  getAllCategories,
  getSiteSettings,
  imageUrl,
} from "@/lib/supabase/queries";

const STATIC_SELECTED_WORKS = [
  { id: "s1", src: "/images/selected-works/heart.png", title: "Black & Grey Realism", category: "Realism", aspect: "aspect-[3/4]" },
  { id: "s2", src: "/images/selected-works/hannya.png", title: "Neo-Traditional Mask", category: "Neo-Traditional", aspect: "aspect-square" },
  { id: "s3", src: "/images/selected-works/hummingbird.png", title: "Fine Line Micro-Realism", category: "Fine Line", aspect: "aspect-[4/5]" },
  { id: "s4", src: "/images/selected-works/eye.png", title: "Surrealist Vision", category: "Surrealism", aspect: "aspect-[4/5]" },
  { id: "s5", src: "/images/selected-works/dragon.png", title: "Japanese Dragon", category: "Neo-Traditional", aspect: "aspect-[3/4]" },
  { id: "s6", src: "/images/selected-works/flora.png", title: "Botanical Fine Line", category: "Fine Line", aspect: "aspect-square" },
];

const STATIC_MASTERS = [
  { id: "01", name: "Erik", role: "Resident Master", image: "/images/artists/artist-1.png", specs: { focus: "Micro-Precision Realism", exp: "12 YRS", status: "Waitlist Only" } },
  { id: "02", name: "Valentina", role: "Senior Master", image: "/images/artists/artist-2.png", specs: { focus: "High-Contrast Blackwork", exp: "8 YRS", status: "Booking Q4" } },
  { id: "03", name: "Julian R.", role: "Neo-Traditional Specialist", image: "/images/artists/artist-3.png", specs: { focus: "Anatomical Vision", exp: "10 YRS", status: "Available" } }
];

export default function Home() {
  // Lightbox State: White Cube Gallery Approach
  const [selectedImage, setSelectedImage] = useState<null | {
    id: string | number;
    src: string;
    title: string;
    category?: string;
  }>(null);

  const [allFeaturedWorks, setAllFeaturedWorks] = useState<
    Array<{ id: string | number; src: string; title: string; category: string; aspect: string }>
  >(STATIC_SELECTED_WORKS);

  const [categoriesList, setCategoriesList] = useState<string[]>([]);
  const [activeCategoryFilter, setActiveCategoryFilter] = useState("All");

  const [masters, setMasters] = useState(STATIC_MASTERS);

  const [heroBgImage, setHeroBgImage] = useState("/images/hero/stupa.jpg");
  const [editorialBgImage, setEditorialBgImage] = useState("/images/healing-projects-editorial.png");
  const [studioBgImage, setStudioBgImage] = useState("/images/studio/sanctuary-architectural.png");

  useEffect(() => {
    // 1. Fetch Categories for Filter Bar
    getAllCategories().then((cats) => {
      if (cats && cats.length > 0) {
        setCategoriesList(["All", ...cats.map((c) => c.title)]);
      }
    }).catch(() => {});

    // 2. Fetch Site Settings for Homepage Images
    getSiteSettings().then((settings) => {
      if (settings) {
        if (settings.hero_image_url || settings.heroImage) setHeroBgImage(imageUrl(settings.hero_image_url || settings.heroImage, 1920));
        if (settings.editorial_image_url || settings.editorialImage) setEditorialBgImage(imageUrl(settings.editorial_image_url || settings.editorialImage, 1200));
        if (settings.studio_image_url || settings.studioImage) setStudioBgImage(imageUrl(settings.studio_image_url || settings.studioImage, 1200));
      }
    }).catch(() => {});

    // 3. Fetch dynamic Featured Artwork from Supabase (fall back to latest 6 real uploads before stock placeholders)
    getFeaturedArtwork()
      .then(async (featured) => {
        const sourceList =
          featured && featured.length > 0
            ? featured
            : (await getAllArtwork()).slice(0, 6);

        if (sourceList && sourceList.length > 0) {
          const aspects = ["aspect-[3/4]", "aspect-square", "aspect-[4/5]", "aspect-[4/5]", "aspect-[3/4]", "aspect-square"];
          setAllFeaturedWorks(
            sourceList.map((item, idx) => ({
              id: item._id,
              src: imageUrl(item.image_url || item.image, 900) || STATIC_SELECTED_WORKS[idx % STATIC_SELECTED_WORKS.length].src,
              title: item.title,
              category: item.categoryRef?.title || item.style || "Custom Style",
              aspect: aspects[idx % aspects.length],
            }))
          );
        }
      })
      .catch(() => {});

    // 4. Fetch dynamic Resident Artists from Supabase
    getAllArtists().then((data) => {
      if (data && data.length > 0) {
        setMasters(
          data.map((a, idx) => ({
            id: `0${idx + 1}`,
            name: a.name,
            role: "Resident Master",
            image: imageUrl(a.avatar_url || a.avatar, 800) || STATIC_MASTERS[idx % STATIC_MASTERS.length].image,
            specs: {
              focus: a.specialty,
              exp: "Master",
              status: "Available",
            },
          }))
        );
      }
    }).catch(() => {});
  }, []);

  // Smart Filter Categories: only show tabs that match >= 1 displayed piece (zero dead tabs)
  const rawTabs = categoriesList.length > 0
    ? categoriesList
    : ["All", "Realism", "Neo-Traditional", "Fine Line", "Surrealism"];

  const filterTabs = rawTabs.filter((tab) => {
    if (tab === "All") return true;
    const filterLower = tab.toLowerCase();
    return allFeaturedWorks.some((item) => {
      const catLower = (item.category || "").toLowerCase();
      const titleLower = (item.title || "").toLowerCase();
      return catLower.includes(filterLower) || titleLower.includes(filterLower);
    });
  });

  const effectiveCategoryFilter = filterTabs.includes(activeCategoryFilter)
    ? activeCategoryFilter
    : "All";

  const displayedWorks = allFeaturedWorks.filter((item) => {
    if (effectiveCategoryFilter === "All") return true;
    const catLower = (item.category || "").toLowerCase();
    const titleLower = (item.title || "").toLowerCase();
    const filterLower = effectiveCategoryFilter.toLowerCase();
    return catLower.includes(filterLower) || titleLower.includes(filterLower);
  });

  // Body Scroll Lock: Surgical Lock during Lightbox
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
    <div className="flex flex-col bg-black">
      {/* 🏛️ HERO SECTION: FULL-BLEED STUPA VISUAL WITH LUXURY OVERLAY */}
      <section className="relative min-h-screen flex items-center justify-center overflow-hidden">
        {/* Background Layer: Cinematic Drone Hover Effect */}
        <motion.div
          animate={{
            scale: [1.01, 1.03, 1.01],
            x: ["0%", "-0.5%", "0%"],
            y: ["0%", "0.5%", "0%"],
          }}
          transition={{
            duration: 25,
            ease: "easeInOut",
            repeat: Infinity,
          }}
          className="absolute inset-0 z-0"
        >
          <Image
            src={heroBgImage}
            alt="Boudhanath Stupa — Art Heals Tattoo Studio Kathmandu"
            fill
            priority
            sizes="100vw"
            className="object-cover object-[center_top] md:object-[center_12%]"
          />
        </motion.div>

        {/* Atmospheric Wind / Dust Particles Overlay */}
        <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden mix-blend-screen opacity-50">
          {[...Array(8)].map((_, i) => (
            <motion.div
              key={i}
              animate={{
                x: ["-10vw", "110vw"],
                y: [
                  `${(i * 12) % 100}vh`,
                  `${((i * 12) % 100) + (i % 2 === 0 ? 10 : -10)}vh`,
                ],
                opacity: [0, 0.5, 0],
              }}
              transition={{
                duration: (i % 4) * 3 + 12,
                ease: "linear",
                repeat: Infinity,
                delay: -(i * 2),
              }}
              className="absolute w-1 h-1 bg-white rounded-full blur-[1px] will-change-transform"
              style={{ top: 0, left: 0 }}
            />
          ))}
        </div>

        {/* Cloud Shadows Passing */}
        <motion.div
          animate={{ opacity: [0.1, 0.4, 0.1] }}
          transition={{
            duration: 18,
            ease: "easeInOut",
            repeat: Infinity,
          }}
          className="absolute inset-0 bg-gradient-to-tr from-black/50 via-transparent to-black/30 z-10 pointer-events-none"
        />

        {/* Base Luxury Overlay */}
        <div className="absolute inset-0 bg-black/25 z-10 pointer-events-none" />

        {/* Floating Narrative Content */}
        <div className="relative z-20 text-center max-w-4xl px-6 pointer-events-none">
          <h1 className="sr-only">Art Heals - Best Tattoo Studio in Kathmandu, Nepal — Fine Art Custom Realism</h1>
        </div>
      </section>

      {/* 📜 EDITORIAL SLOGAN SECTION (Scroll-Reveal) */}
      <section className="bg-[#050505] py-24 md:py-32 px-6 border-b border-white/5 flex items-center justify-center">
        <div className="max-w-4xl mx-auto text-center">
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            viewport={{ once: true, margin: "-100px" }}
            className="font-sans text-xs md:text-sm tracking-[0.6em] md:tracking-[0.8em] uppercase text-zinc-400 mb-12 block font-medium"
          >
            Custom Tattoos · Walk-ins Welcome · Kathmandu
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            viewport={{ once: true, margin: "-100px" }}
            className="text-white text-2xl md:text-4xl lg:text-5xl font-serif font-light leading-tight md:leading-snug max-w-3xl mx-auto"
          >
            Whether it&apos;s your first tattoo or your twentieth — we&apos;re here for it. Custom designs, quality ink, and artists who actually care. <span className="italic text-zinc-400">Walk in or book ahead. Kathmandu&apos;s home for tattoo art.</span>
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            viewport={{ once: true, margin: "-100px" }}
            className="mt-16 flex justify-center"
          >
            <Link
              href="/inquire"
              className="group relative inline-flex items-center gap-6 border border-white/20 px-10 py-5 font-sans text-xs tracking-[0.4em] uppercase text-white hover:bg-white hover:text-black transition-all duration-300 cursor-pointer overflow-hidden"
            >
              <span className="relative z-10 font-bold">Book Your Session</span>
              <div className="w-6 h-[1px] bg-white group-hover:bg-black group-hover:w-10 transition-all duration-300 relative z-10" />
            </Link>
          </motion.div>
        </div>
      </section>

      {/* 🌿 HEALING PROJECTS: EDITORIAL SPLIT-SCREEN */}
      <section className="bg-black border-t border-white/5 overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-2 min-h-[85vh]">
          {/* Left: Typography Column */}
          <div className="flex flex-col justify-center px-8 sm:px-12 md:px-16 lg:px-20 py-24 lg:py-0 order-2 lg:order-1">
            <motion.span
              initial={{ opacity: 0, y: 15 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              viewport={{ once: true, margin: "-100px" }}
              className="font-sans text-[9px] tracking-[0.5em] uppercase text-white/30 mb-8 block"
            >
              Editorial Feature &bull; Life Updates
            </motion.span>

            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              viewport={{ once: true, margin: "-100px" }}
              className="font-serif text-5xl sm:text-6xl md:text-7xl lg:text-8xl font-light italic text-white leading-none mb-10"
            >
              Healing
              <br />
              <span className="not-italic">Projects.</span>
            </motion.h2>

            <motion.p
              initial={{ opacity: 0, y: 15 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              viewport={{ once: true, margin: "-100px" }}
              className="font-sans text-sm md:text-base text-white/50 leading-relaxed max-w-sm mb-12 font-light"
            >
              Life lately has felt like a collection of small, quiet turning points — moments that asked me to slow down, listen, and let the body speak what the mind had been too afraid to say.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 15 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              viewport={{ once: true, margin: "-100px" }}
            >
              <Link
                href="/healing-projects"
                className="group inline-flex items-center gap-5 text-white hover:text-white/60 transition-colors duration-200"
              >
                <span className="font-sans text-[10px] tracking-[0.4em] uppercase font-bold">Read the story</span>
                <div className="w-8 h-[1px] bg-white group-hover:w-16 transition-all duration-300 ease-out" />
              </Link>
            </motion.div>
          </div>

          {/* Right: Full-bleed Portrait Image */}
          <div className="relative min-h-[60vh] lg:min-h-full order-1 lg:order-2 overflow-hidden">
            <motion.div
              initial={{ scale: 1.05 }}
              whileInView={{ scale: 1 }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
              viewport={{ once: true, margin: "-100px" }}
              className="absolute inset-0 will-change-transform"
            >
              <Image
                src={editorialBgImage}
                alt="Healing Projects — Art Heals Atelier"
                fill
                className="object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-black via-black/30 to-transparent lg:from-black lg:via-black/20 lg:to-transparent" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* 🏛️ THE SANCTUARY: ETHOS & ENVIRONMENT */}
      <section className="py-24 md:py-32 bg-black border-t border-white/5 overflow-hidden">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 lg:gap-24 items-start">

            {/* Left Column: The Narrative */}
            <div className="lg:col-span-5 flex flex-col pt-4">
              <motion.span
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                viewport={{ once: true }}
                className="text-zinc-500 text-[10px] md:text-xs font-semibold tracking-[0.4em] uppercase block mb-12"
              >
                How We Work.
              </motion.span>

              <motion.h2
                initial={{ opacity: 0, y: 15 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05, duration: 0.4 }}
                viewport={{ once: true }}
                className="text-white text-3xl md:text-4xl lg:text-5xl font-serif leading-[1.1] mb-16 lg:mb-24"
              >
                Built Around the Craft.
              </motion.h2>

              <div className="space-y-12 md:space-y-16">
                {/* Pillar 01: Integrity */}
                <motion.div
                  initial={{ opacity: 0, x: -10 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1, duration: 0.35 }}
                  viewport={{ once: true }}
                  className="flex flex-col"
                >
                  <span className="text-zinc-600 text-sm font-sans mb-4 border-b border-white/10 w-8 pb-2">01.</span>
                  <h3 className="text-white text-xl font-serif mb-4">Clean & Safe</h3>
                  <p className="text-zinc-400 font-light leading-relaxed max-w-sm">
                    Single-use needles, autoclave sterilization, and premium inks. We take hygiene as seriously as we take art.
                  </p>
                </motion.div>

                {/* Pillar 02: Innovation */}
                <motion.div
                  initial={{ opacity: 0, x: -10 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.15, duration: 0.35 }}
                  viewport={{ once: true }}
                  className="flex flex-col"
                >
                  <span className="text-zinc-600 text-sm font-sans mb-4 border-b border-white/10 w-8 pb-2">02.</span>
                  <h3 className="text-white text-xl font-serif mb-4">Made for You</h3>
                  <p className="text-zinc-400 font-light leading-relaxed max-w-sm">
                    Whether you walk in with a spark of an idea or a fully formed vision — we&apos;ll make it real. Custom work is our speciality.
                  </p>
                </motion.div>
              </div>
            </div>

            {/* Right Column: Architectural Visual */}
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              whileInView={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.08, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              viewport={{ once: true }}
              className="lg:col-span-7 relative will-change-transform"
            >
              <div className="relative aspect-[3/4] md:aspect-[4/5] overflow-hidden border border-white/10 bg-zinc-900 group">
                <Image
                  src={studioBgImage}
                  alt="Art Heals Studio Environment"
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  priority
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
              </div>
            </motion.div>

          </div>
        </div>
      </section>

      {/* 🖼️ SELECTED WORKS: MASONRY PORTFOLIO WITH CATEGORY FILTER TABS */}
      <section className="bg-zinc-950 py-24 md:py-32 px-6 border-t border-white/5">
        <div className="max-w-7xl mx-auto flex flex-col items-center">
          <div className="text-center mb-10 flex flex-col items-center gap-3">
            <span className="text-zinc-500 text-[10px] sm:text-xs font-semibold tracking-[0.4em] uppercase block">
              Our Work
            </span>
            <Link
              href="/gallery"
              className="group inline-flex items-center gap-3 text-3xl md:text-5xl font-serif text-white tracking-[0.15em] uppercase hover:text-zinc-300 transition-colors"
            >
              <span>Selected Works.</span>
              <ArrowRight size={24} className="opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 hidden md:inline-block" />
            </Link>
            <p className="text-white/40 font-sans text-xs tracking-wider max-w-lg mt-2 font-light">
              Browse our portfolio by style. Tap any piece for a closer look.
            </p>
            <Link
              href="/gallery"
              className="font-sans text-[10px] tracking-[0.3em] uppercase text-emerald-400 hover:text-emerald-300 underline underline-offset-4 mt-1"
            >
              Explore Full Gallery Archive &rarr;
            </Link>
          </div>

          {/* Interactive Category Filter Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 mb-14 max-w-3xl">
            {filterTabs.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategoryFilter(cat)}
                className={`font-sans text-[10px] tracking-[0.25em] uppercase px-5 py-2.5 rounded-full transition-all duration-300 cursor-pointer border ${
                  activeCategoryFilter === cat || (cat === "All" && effectiveCategoryFilter === "All")
                    ? "bg-white text-black font-bold border-white shadow-[0_0_15px_rgba(255,255,255,0.2)]"
                    : "bg-white/5 text-white/50 border-white/10 hover:text-white hover:border-white/30"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* CSS Masonry Grid with Staggered Intro */}
          <motion.div
            layout
            initial="hidden"
            whileInView="visible"
            variants={{
              hidden: { opacity: 0 },
              visible: {
                opacity: 1,
                transition: { staggerChildren: 0.1 }
              }
            }}
            viewport={{ once: true, margin: "-100px" }}
            className="w-full columns-1 sm:columns-2 lg:columns-3 gap-6 space-y-6"
          >
            <AnimatePresence mode="popLayout">
              {displayedWorks.map((item) => (
                <motion.div
                  layout
                  key={item.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.4 }}
                  onClick={() => setSelectedImage(item)}
                  className={`break-inside-avoid relative overflow-hidden group cursor-pointer ${item.aspect} bg-zinc-900 border border-white/5`}
                >
                  <Image
                    src={item.src}
                    alt={item.title}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    className="object-cover transition-all duration-300 ease-out group-hover:scale-105 grayscale group-hover:grayscale-0"
                  />

                  {/* Luxury Hover Overlay with Title & Style Category Badge */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-all duration-250 ease-out flex flex-col justify-end p-8 z-10 pro-glass">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-emerald-400 text-[9px] font-sans tracking-[0.3em] uppercase font-bold bg-emerald-950/60 border border-emerald-500/30 px-2.5 py-1 rounded-full">
                        {item.category}
                      </span>
                    </div>
                    <h3 className="text-white text-xl md:text-2xl font-serif tracking-wide italic leading-snug">
                      {item.title}
                    </h3>
                    <span className="text-white/50 text-[9px] font-mono tracking-widest uppercase mt-3 flex items-center gap-2">
                      <span>View Full Size</span>
                      <ArrowRight size={11} />
                    </span>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>

          {displayedWorks.length === 0 && (
            <div className="text-center py-20 text-white/30 font-sans text-xs uppercase tracking-widest border border-dashed border-white/10 rounded-2xl w-full max-w-md my-8">
              No featured works found in &ldquo;{activeCategoryFilter}&rdquo; category.
            </div>
          )}

          {/* Footer CTA */}
          <div className="mt-16">
            <Link
              href="/gallery"
              className="group flex items-center gap-4 border border-white/20 px-10 py-4 text-white text-[10px] tracking-[0.3em] uppercase hover:bg-white hover:text-black transition-all cursor-pointer"
            >
              <span>Enter the Full Gallery Archive</span>
              <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
        </div>
      </section>

      {/* 👨‍🎨 THE MASTER GALLERY: THREE HANDS. THREE LEGACIES. */}
      <section className="bg-black py-24 md:py-32 border-t border-white/5 overflow-hidden">
        <div className="max-w-7xl mx-auto px-6">

          {/* Section Narrative */}
          <div className="text-center max-w-2xl mx-auto mb-20 md:mb-28">
            <motion.span
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              viewport={{ once: true }}
              className="text-zinc-500 text-[10px] sm:text-xs font-semibold tracking-[0.4em] uppercase block mb-6"
            >
              Our Artists.
            </motion.span>
            <motion.h2
              initial={{ opacity: 0, y: 15 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05, duration: 0.4 }}
              viewport={{ once: true }}
              className="text-white text-4xl md:text-5xl lg:text-6xl font-serif leading-tight mb-8"
            >
              Meet the Team.
            </motion.h2>
            <motion.p
              initial={{ opacity: 0, y: 15 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.4 }}
              viewport={{ once: true }}
              className="text-zinc-400 text-base md:text-lg font-light leading-relaxed max-w-xl mx-auto"
            >
              Different styles, same obsession with quality. Every artist here is focused on creating work that lasts a lifetime.
            </motion.p>
          </div>

          {/* Artist Grid: 3-Column Symmetrical Showcase */}
          <motion.div
            initial="hidden"
            whileInView="visible"
            variants={{
              hidden: { opacity: 0 },
              visible: {
                opacity: 1,
                transition: { staggerChildren: 0.08 }
              }
            }}
            viewport={{ once: true, margin: "-100px" }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-16 md:gap-y-24"
          >
            {masters.map((master) => (
              <motion.div
                key={master.id}
                variants={{
                  hidden: { opacity: 0, y: 25 },
                  visible: { opacity: 1, y: 0 }
                }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="group flex flex-col"
              >
                {/* Portrait Container */}
                <div className="relative aspect-[3/4] overflow-hidden bg-zinc-950 border border-white/5 mb-8">
                  <Image
                    src={master.image}
                    fill
                    alt={master.name}
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    className="object-cover grayscale opacity-80 transition-all duration-300 ease-out group-hover:grayscale-0 group-hover:opacity-100 group-hover:scale-[1.03]"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-black/10 mix-blend-overlay pointer-events-none" />
                </div>

                {/* Master Details */}
                <div className="flex flex-col space-y-4">
                  <div className="flex flex-col">
                    <h3 className="text-2xl text-white font-serif tracking-wide mb-1 transition-colors duration-500 group-hover:text-white">
                      {master.name}
                    </h3>
                    <p className="text-[10px] text-zinc-500 uppercase tracking-[0.3em] font-medium">
                      {master.role}
                    </p>
                  </div>

                  {/* Horizontal Spec Strip */}
                  <div className="pt-4 border-t border-white/10 grid grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-[9px] text-zinc-600 uppercase tracking-widest font-mono">Style</span>
                      <p className="text-white/80 text-[11px] font-sans tracking-tight uppercase leading-none">
                        {master.specs.focus}
                      </p>
                    </div>
                    <div className="flex flex-col gap-1 text-right">
                      <span className="text-[9px] text-zinc-600 uppercase tracking-widest font-mono">Status</span>
                      <div className="flex items-center gap-2 justify-end">
                        <p className="text-white/80 text-[10px] uppercase tracking-widest leading-none">
                          {master.specs.status}
                        </p>
                        <div
                          className={`w-1.5 h-1.5 rounded-full animate-pulse transition-all duration-500 ${
                            master.specs.status.includes("Available")
                              ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
                              : "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]"
                          }`}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>

        </div>
      </section>

      {/* 🔍 LIGHTBOX MODAL: THE WHITE CUBE GALLERY WITH TITLE, TAG & INQUIRE CTA */}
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
            {/* Top Bar: Minimalist Logo & Close Button */}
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

            {/* Bottom Exhibition Bar: Title, Category Badge & Inquire Action */}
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
