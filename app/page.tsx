"use client";

import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowRight, Clock, ExternalLink, MapPin, MessageCircle, X } from "lucide-react";
import { useState, useEffect } from "react";
import StudioStatusBadge from "@/components/StudioStatusBadge";
import StudioLocationMap, { resolveStudioMapsUrl } from "@/components/StudioLocationMap";
import {
  getFeaturedArtwork,
  getAllArtwork,
  getAllArtists,
  getAllCategories,
  getAllHealingProjects,
  getSiteSettings,
  imageUrl,
  type SiteSettings,
  type HealingProject,
} from "@/lib/supabase/queries";

interface SelectedWorkItem {
  id: string | number;
  src: string;
  title: string;
  category: string;
  artist?: string;
  description?: string;
  aspect: string;
}

const STATIC_SELECTED_WORKS: SelectedWorkItem[] = [
  { id: "s1", src: "/images/selected-works/heart.png", title: "Black & Grey Realism", category: "Realism", aspect: "aspect-[3/4]" },
  { id: "s2", src: "/images/selected-works/hannya.png", title: "Neo-Traditional Mask", category: "Neo-Traditional", aspect: "aspect-square" },
  { id: "s3", src: "/images/selected-works/hummingbird.png", title: "Fine Line Micro-Realism", category: "Fine Line", aspect: "aspect-[4/5]" },
  { id: "s4", src: "/images/selected-works/eye.png", title: "Surrealist Vision", category: "Surrealism", aspect: "aspect-[4/5]" },
  { id: "s5", src: "/images/selected-works/dragon.png", title: "Japanese Dragon", category: "Neo-Traditional", aspect: "aspect-[3/4]" },
  { id: "s6", src: "/images/selected-works/flora.png", title: "Botanical Fine Line", category: "Fine Line", aspect: "aspect-square" },
];

const STATIC_MASTERS = [
  { id: "01", name: "Erik", role: "Resident Master", image: "/images/artists/artist-1.png", specs: { focus: "Micro-Precision Realism", status: "Waitlist Only" } },
  { id: "02", name: "Valentina", role: "Senior Master", image: "/images/artists/artist-2.png", specs: { focus: "High-Contrast Blackwork", status: "Booking Q4" } },
  { id: "03", name: "Julian R.", role: "Neo-Traditional Specialist", image: "/images/artists/artist-3.png", specs: { focus: "Anatomical Vision", status: "Available" } },
];

export default function Home() {
  const shouldReduceMotion = useReducedMotion();

  // Lightbox State: White Cube Gallery Approach
  const [selectedImage, setSelectedImage] = useState<null | {
    id: string | number;
    src: string;
    title: string;
    category?: string;
    artist?: string;
    description?: string;
  }>(null);

  const [allFeaturedWorks, setAllFeaturedWorks] = useState<SelectedWorkItem[]>(STATIC_SELECTED_WORKS);
  const [categoriesList, setCategoriesList] = useState<string[]>([]);
  const [activeCategoryFilter, setActiveCategoryFilter] = useState("All");
  const [masters, setMasters] = useState(STATIC_MASTERS);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [featuredStory, setFeaturedStory] = useState<HealingProject | null>(null);

  const [heroBgImage, setHeroBgImage] = useState("/images/hero/stupa.jpg");
  const [editorialBgImage, setEditorialBgImage] = useState("/images/healing-projects-editorial.png");
  const [studioBgImage, setStudioBgImage] = useState("/images/studio/sanctuary-architectural.png");

  useEffect(() => {
    // 1. Fetch Categories for Filter Bar
    getAllCategories()
      .then((cats) => {
        if (cats && cats.length > 0) {
          setCategoriesList(["All", ...cats.map((c) => c.title)]);
        }
      })
      .catch(() => {});

    // 2. Fetch Site Settings for Homepage Visuals & Closing CTA Details
    getSiteSettings()
      .then((settings) => {
        if (settings) {
          setSiteSettings(settings);
          if (settings.hero_image_url || settings.heroImage) {
            setHeroBgImage(imageUrl(settings.hero_image_url || settings.heroImage, 1920));
          }
          if (settings.editorial_image_url || settings.editorialImage) {
            setEditorialBgImage(imageUrl(settings.editorial_image_url || settings.editorialImage, 1200));
          }
          if (settings.studio_image_url || settings.studioImage) {
            setStudioBgImage(imageUrl(settings.studio_image_url || settings.studioImage, 1200));
          }
        }
      })
      .catch(() => {});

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
              artist: item.artist?.name,
              description: item.description,
              aspect: aspects[idx % aspects.length],
            }))
          );
        }
      })
      .catch(() => {});

    // 4. Fetch dynamic Resident Artists from Supabase
    getAllArtists()
      .then((data) => {
        if (data && data.length > 0) {
          setMasters(
            data.map((a, idx) => ({
              id: a._id || `0${idx + 1}`,
              name: a.name,
              role: "Resident Master",
              image: imageUrl(a.avatar_url || a.avatar, 800) || STATIC_MASTERS[idx % STATIC_MASTERS.length].image,
              specs: {
                focus: a.specialty || "Custom Tattooing",
                status: "Available",
              },
            }))
          );
        }
      })
      .catch(() => {});

    // 5. Fetch latest published Healing Project for Section 6 dynamic teaser
    getAllHealingProjects()
      .then((stories) => {
        if (stories && stories.length > 0) {
          setFeaturedStory(stories[0]);
        }
      })
      .catch(() => {});
  }, []);

  // Smart Filter Categories: only show tabs that match >= 1 displayed piece (zero dead tabs)
  const rawTabs =
    categoriesList.length > 0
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

  // Body Scroll Lock & Escape Key during Lightbox
  useEffect(() => {
    if (!selectedImage) return;

    const scrollBarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    document.body.style.paddingRight = `${scrollBarWidth}px`;
    document.documentElement.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedImage(null);
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = "unset";
      document.body.style.paddingRight = "0px";
      document.documentElement.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedImage]);

  const mastersGridCols =
    masters.length === 4
      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-14"
      : masters.length === 2
      ? "grid-cols-1 sm:grid-cols-2 max-w-4xl mx-auto gap-x-10 gap-y-14"
      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-14 md:gap-y-20";

  const studioAddress = siteSettings?.address || "Thamel, Kathmandu, Nepal";
  const studioHours = siteSettings?.hours || "10:00 – 20:00 Daily";
  const studioMapsUrl = resolveStudioMapsUrl(siteSettings);
  const whatsappDigits = siteSettings?.phone ? siteSettings.phone.replace(/[^0-9]/g, "") : "";

  // Healing Projects Section 6: respect explicit custom Site Visuals upload, otherwise use latest story cover
  const hasCustomEditorialOverride = Boolean(
    siteSettings?.editorial_image_url &&
      (siteSettings.editorial_image_url.startsWith("http://") ||
        siteSettings.editorial_image_url.startsWith("https://"))
  );
  const healingSectionImage = hasCustomEditorialOverride
    ? editorialBgImage
    : featuredStory?.cover_image_url || featuredStory?.coverImage
    ? imageUrl(featuredStory.cover_image_url || featuredStory.coverImage, 1200)
    : editorialBgImage;
  const healingStoryHref = featuredStory?.slug?.current
    ? `/healing-projects/${featuredStory.slug.current}`
    : "/healing-projects";
  const hasCustomStoryTitle = Boolean(
    featuredStory?.title &&
      featuredStory.title.trim().toLowerCase() !== "healing projects." &&
      featuredStory.title.trim().toLowerCase() !== "healing projects"
  );

  return (
    <div className="flex flex-col bg-black">
      {/* 1. CINEMATIC HERO: FULL-BLEED STUPA WITH RESTRAINED BOTTOM EDITORIAL OVERLAY */}
      <section className="relative min-h-dvh flex flex-col justify-end overflow-hidden">
        {/* Background Layer: Subtle Cinematic Drift (respects prefers-reduced-motion) */}
        <motion.div
          animate={
            shouldReduceMotion
              ? undefined
              : {
                  scale: [1.01, 1.03, 1.01],
                  x: ["0%", "-0.5%", "0%"],
                  y: ["0%", "0.5%", "0%"],
                }
          }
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
        {!shouldReduceMotion && (
          <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden mix-blend-screen opacity-40">
            {[...Array(6)].map((_, i) => (
              <motion.div
                key={i}
                animate={{
                  x: ["-10vw", "110vw"],
                  y: [
                    `${(i * 15) % 100}vh`,
                    `${((i * 15) % 100) + (i % 2 === 0 ? 8 : -8)}vh`,
                  ],
                  opacity: [0, 0.45, 0],
                }}
                transition={{
                  duration: (i % 4) * 3 + 14,
                  ease: "linear",
                  repeat: Infinity,
                  delay: -(i * 2),
                }}
                className="absolute w-1 h-1 bg-white rounded-full blur-[1px] will-change-transform"
                style={{ top: 0, left: 0 }}
              />
            ))}
          </div>
        )}

        {/* Scrims: Keep upper Stupa luminous & unobstructed while grounding bottom editorial text */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/90 z-10 pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black via-black/55 to-transparent z-10 pointer-events-none" />

        {/* Bottom-Anchored Editorial Content */}
        <div className="relative z-20 w-full max-w-7xl mx-auto px-6 lg:px-8 pt-36 pb-12 md:pb-16">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 lg:gap-12">
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-2xl"
            >
              <span className="font-sans text-[10px] md:text-xs tracking-[0.4em] uppercase text-white/75 mb-4 block font-medium">
                Kathmandu, Nepal &middot; Custom &amp; Walk-Ins
              </span>
              <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-light text-white leading-[1.06] tracking-tight">
                Fine-Art Tattoos,
                <br />
                <span className="italic text-white/85">Crafted to Heal.</span>
              </h1>
            </motion.div>

            {/* Primary & Secondary Hero CTAs */}
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 shrink-0"
            >
              <Link
                href="/inquire"
                className="group inline-flex items-center justify-center gap-3.5 bg-white text-black px-8 py-4 min-h-[48px] font-sans text-[11px] tracking-[0.3em] uppercase font-bold hover:bg-zinc-200 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
              >
                <span>Book Your Session</span>
                <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform duration-200" />
              </Link>
              <a
                href="#selected-works"
                className="group inline-flex items-center justify-center gap-3 border border-white/30 bg-black/40 backdrop-blur-md text-white px-7 py-4 min-h-[48px] font-sans text-[11px] tracking-[0.3em] uppercase hover:border-white hover:bg-white/10 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
              >
                <span>Explore Works</span>
                <ArrowDown size={14} className="group-hover:translate-y-0.5 transition-transform duration-200" />
              </a>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. COMPACT EDITORIAL MANIFESTO STRIP */}
      <section className="bg-[#050505] py-16 md:py-24 px-6 border-y border-white/5">
        <div className="max-w-4xl mx-auto text-center">
          <motion.span
            initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            viewport={{ once: true, margin: "-80px" }}
            className="font-sans text-[10px] md:text-xs tracking-[0.45em] uppercase text-zinc-400 mb-6 block font-medium"
          >
            Custom Tattoos &middot; Walk-Ins Welcome &middot; Thamel
          </motion.span>

          <motion.p
            initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.06, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            viewport={{ once: true, margin: "-80px" }}
            className="text-white text-xl sm:text-2xl md:text-3xl lg:text-4xl font-serif font-light leading-snug max-w-3xl mx-auto"
          >
            Whether it&apos;s your first tattoo or your twentieth — custom designs, sterile precision, and artists who actually care.{" "}
            <span className="italic text-zinc-400">Kathmandu&apos;s sanctuary for tattoo art.</span>
          </motion.p>
        </div>
      </section>

      {/* 3. SELECTED WORKS: IMMEDIATE PROOF OF CRAFT (MASONRY + ZERO-DEAD-TAB STYLE FILTERS) */}
      <section id="selected-works" className="bg-zinc-950 py-24 md:py-32 px-6 border-b border-white/5 scroll-mt-12">
        <div className="max-w-7xl mx-auto flex flex-col items-center">
          <div className="text-center mb-10 flex flex-col items-center gap-3">
            <span className="text-zinc-400 text-[10px] sm:text-xs font-semibold tracking-[0.4em] uppercase block">
              Our Work
            </span>
            <h2 className="text-4xl md:text-5xl lg:text-6xl font-serif text-white leading-tight">
              Selected <span className="italic">Works.</span>
            </h2>
            <p className="text-zinc-400 font-sans text-sm md:text-base max-w-lg mt-1 font-light">
              Curated pieces from our Kathmandu atelier. Filter by style or tap any work for a closer look.
            </p>
          </div>

          {/* Interactive Style Filter Pills */}
          <div
            role="group"
            aria-label="Filter featured works by tattoo style"
            className="flex flex-wrap items-center justify-center gap-2.5 mb-14 max-w-3xl"
          >
            {filterTabs.map((cat) => {
              const isActive =
                activeCategoryFilter === cat || (cat === "All" && effectiveCategoryFilter === "All");
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveCategoryFilter(cat)}
                  className={`font-sans text-[10px] tracking-[0.25em] uppercase px-5 py-2.5 min-h-[40px] rounded-full transition-colors duration-200 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 ${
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

          {/* CSS Masonry Grid */}
          <motion.div
            layout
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
            className="w-full columns-1 sm:columns-2 lg:columns-3 gap-6 space-y-6"
          >
            <AnimatePresence mode="popLayout">
              {displayedWorks.map((item) => (
                <motion.button
                  type="button"
                  layout
                  key={item.id}
                  initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.3 }}
                  onClick={() => setSelectedImage(item)}
                  aria-label={`Inspect ${item.title} (${item.category}) in full size`}
                  className={`w-full text-left block break-inside-avoid relative overflow-hidden group cursor-pointer ${item.aspect} bg-zinc-900 border border-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70`}
                >
                  <Image
                    src={item.src}
                    alt={item.title}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    className="object-cover transition-all duration-300 ease-out group-hover:scale-105 md:grayscale md:group-hover:grayscale-0"
                  />

                  {/* Caption Overlay (subtle bottom bar on mobile touch, rich hover reveal on desktop) */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity duration-250 ease-out flex flex-col justify-end p-6 md:p-8 z-10">
                    <div className="flex items-center flex-wrap gap-2 mb-2">
                      <span className="text-emerald-300 text-[9px] font-sans tracking-[0.28em] uppercase font-bold bg-emerald-950/75 border border-emerald-500/30 px-2.5 py-1 rounded-full">
                        {item.category}
                      </span>
                      {item.artist && (
                        <span className="text-white/70 text-[10px] font-sans tracking-wider">
                          by {item.artist}
                        </span>
                      )}
                    </div>
                    <h3 className="text-white text-xl md:text-2xl font-serif tracking-wide italic leading-snug">
                      {item.title}
                    </h3>
                    <span className="text-white/65 text-[9px] font-mono tracking-widest uppercase mt-2.5 inline-flex items-center gap-2">
                      <span>View Full Size</span>
                      <ArrowRight size={11} />
                    </span>
                  </div>
                </motion.button>
              ))}
            </AnimatePresence>
          </motion.div>

          {displayedWorks.length === 0 && (
            <div className="text-center py-20 text-white/45 font-sans text-xs uppercase tracking-widest border border-dashed border-white/10 rounded-2xl w-full max-w-md my-8">
              No featured works found in &ldquo;{activeCategoryFilter}&rdquo; category.
            </div>
          )}

          {/* Tier 2 Secondary CTA */}
          <div className="mt-16">
            <Link
              href="/gallery"
              className="group inline-flex items-center gap-4 border border-white/25 px-10 py-4 min-h-[48px] text-white text-[10px] tracking-[0.3em] uppercase hover:bg-white hover:text-black transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
            >
              <span>Enter the Full Gallery Archive</span>
              <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform duration-200" />
            </Link>
          </div>
        </div>
      </section>

      {/* 4. MEET THE MASTERS: DIRECT ART -> ARTIST DISCOVERY */}
      <section className="bg-black py-24 md:py-32 border-b border-white/5 overflow-hidden">
        <div className="max-w-7xl mx-auto px-6">
          {/* Section Narrative */}
          <div className="text-center max-w-2xl mx-auto mb-16 md:mb-24">
            <motion.span
              initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              viewport={{ once: true }}
              className="text-zinc-400 text-[10px] sm:text-xs font-semibold tracking-[0.4em] uppercase block mb-4"
            >
              Our Artists
            </motion.span>
            <motion.h2
              initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05, duration: 0.4 }}
              viewport={{ once: true }}
              className="text-white text-4xl md:text-5xl lg:text-6xl font-serif leading-tight mb-6"
            >
              Meet the <span className="italic">Masters.</span>
            </motion.h2>
            <motion.p
              initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.4 }}
              viewport={{ once: true }}
              className="text-zinc-400 text-base md:text-lg font-light leading-relaxed max-w-xl mx-auto"
            >
              Different styles, same obsession with precision. Select an artist to browse their portfolio.
            </motion.p>
          </div>

          {/* Responsive Balanced Artist Grid (adapts cleanly for 2, 3, or 4 artists) */}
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
            className={`grid ${mastersGridCols}`}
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
                <Link
                  href={`/gallery?artist=${encodeURIComponent(master.name)}`}
                  className="group flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-4 focus-visible:ring-offset-black"
                >
                  {/* Portrait Container */}
                  <div className="relative aspect-[3/4] overflow-hidden bg-zinc-950 border border-white/10 mb-6">
                    <Image
                      src={master.image}
                      fill
                      alt={`${master.name} — ${master.specs.focus}`}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="object-cover md:grayscale opacity-90 md:opacity-80 transition-all duration-300 ease-out group-hover:grayscale-0 group-hover:opacity-100 group-hover:scale-[1.03]"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none" />
                  </div>

                  {/* Master Details */}
                  <div className="flex flex-col space-y-4">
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
                        <p className="text-white/85 text-[11px] font-sans tracking-tight uppercase leading-snug">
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
                            className={`w-1.5 h-1.5 rounded-full ${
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
              </motion.div>
            ))}
          </motion.div>

          {/* Tier 3 Editorial Link to Full Bios */}
          <div className="mt-16 flex justify-center">
            <Link
              href="/artists"
              className="group inline-flex items-center gap-4 text-white/80 hover:text-white transition-colors duration-200 cursor-pointer py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <span className="font-sans text-[10px] tracking-[0.35em] uppercase font-semibold">
                Explore Full Artist Bios &amp; Profiles
              </span>
              <div className="w-8 h-[1px] bg-white/60 group-hover:bg-white group-hover:w-14 transition-all duration-250 ease-out" />
            </Link>
          </div>
        </div>
      </section>

      {/* 5. THE SANCTUARY: TRUST, HYGIENE & STUDIO SPACE (COPY LEFT · PHOTO RIGHT) */}
      <section className="py-24 md:py-32 bg-[#060606] border-b border-white/5 overflow-hidden">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-14 lg:gap-20 items-center">
            {/* Left Column: Narrative & Trust Pillars */}
            <div className="lg:col-span-5 flex flex-col">
              <motion.span
                initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                viewport={{ once: true }}
                className="text-zinc-400 text-[10px] md:text-xs font-semibold tracking-[0.4em] uppercase block mb-5"
              >
                The Sanctuary
              </motion.span>

              <motion.h2
                initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05, duration: 0.4 }}
                viewport={{ once: true }}
                className="text-white text-4xl md:text-5xl lg:text-6xl font-serif leading-[1.08] mb-12 lg:mb-16"
              >
                Built Around
                <br />
                <span className="italic">the Craft.</span>
              </motion.h2>

              <div className="space-y-10 md:space-y-12">
                {/* Pillar 01: Hygiene */}
                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, x: -10 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.08, duration: 0.35 }}
                  viewport={{ once: true }}
                  className="flex flex-col"
                >
                  <span className="text-zinc-500 text-xs font-mono mb-3 border-b border-white/10 w-8 pb-2">
                    01.
                  </span>
                  <h3 className="text-white text-xl font-serif mb-3">Clean &amp; Safe</h3>
                  <p className="text-zinc-400 text-sm md:text-base font-light leading-relaxed max-w-sm">
                    Single-use sterile needles, hospital-grade autoclave sterilization, and vegan-friendly archival inks. We take hygiene as seriously as we take art.
                  </p>
                </motion.div>

                {/* Pillar 02: Bespoke Design */}
                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, x: -10 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.14, duration: 0.35 }}
                  viewport={{ once: true }}
                  className="flex flex-col"
                >
                  <span className="text-zinc-500 text-xs font-mono mb-3 border-b border-white/10 w-8 pb-2">
                    02.
                  </span>
                  <h3 className="text-white text-xl font-serif mb-3">Made for You</h3>
                  <p className="text-zinc-400 text-sm md:text-base font-light leading-relaxed max-w-sm">
                    Whether you walk in with a spark of an idea or a fully formed reference — every composition is drawn to fit your anatomy and story.
                  </p>
                </motion.div>
              </div>

              {/* Tier 3 Editorial Links */}
              <div className="mt-12 pt-8 border-t border-white/10 flex flex-wrap items-center gap-x-8 gap-y-4">
                <Link
                  href="/studio"
                  className="group inline-flex items-center gap-3 text-white hover:text-zinc-300 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  <span className="font-sans text-[10px] tracking-[0.35em] uppercase font-bold">
                    Explore the Studio
                  </span>
                  <div className="w-7 h-[1px] bg-white group-hover:w-12 transition-all duration-250 ease-out" />
                </Link>
                <Link
                  href="/aftercare"
                  className="font-sans text-[10px] tracking-[0.3em] uppercase text-zinc-400 hover:text-white transition-colors duration-200 cursor-pointer underline underline-offset-4 decoration-white/25 hover:decoration-white"
                >
                  Aftercare Guide
                </Link>
              </div>
            </div>

            {/* Right Column: Architectural Visual */}
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.98 }}
              whileInView={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.08, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              viewport={{ once: true }}
              className="lg:col-span-7 relative will-change-transform"
            >
              <div className="relative aspect-[3/4] md:aspect-[4/5] overflow-hidden border border-white/10 bg-zinc-900 group">
                <Image
                  src={studioBgImage}
                  alt="Art Heals Studio Interior in Kathmandu"
                  fill
                  sizes="(max-width: 1024px) 100vw, 55vw"
                  className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 6. HEALING PROJECTS: EMOTIONAL DIFFERENTIATOR (FLIPPED Z-PATTERN: PHOTO LEFT · COPY RIGHT) */}
      <section className="bg-black border-b border-white/5 overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-2 min-h-[78vh]">
          {/* Left: Full-bleed Portrait Image */}
          <div className="relative min-h-[55vh] lg:min-h-full overflow-hidden">
            <motion.div
              initial={shouldReduceMotion ? false : { scale: 1.04 }}
              whileInView={{ scale: 1 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              viewport={{ once: true, margin: "-80px" }}
              className="absolute inset-0 will-change-transform"
            >
              <Image
                src={healingSectionImage}
                alt={featuredStory?.title || "Healing Projects — Art Heals Atelier"}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover object-center"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent lg:bg-gradient-to-l lg:from-black lg:via-black/25 lg:to-transparent pointer-events-none" />
            </motion.div>
          </div>

          {/* Right: Editorial Story Column */}
          <div className="flex flex-col justify-center px-8 sm:px-12 md:px-16 lg:px-20 py-20 lg:py-24">
            <motion.span
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              viewport={{ once: true, margin: "-80px" }}
              className="font-sans text-[10px] tracking-[0.45em] uppercase text-zinc-400 mb-6 block font-medium"
            >
              {featuredStory?.subtitle
                ? `Healing Projects · ${featuredStory.subtitle}`
                : "Editorial Journal · Healing Stories"}
            </motion.span>

            <motion.h2
              initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              viewport={{ once: true, margin: "-80px" }}
              className="font-serif text-4xl sm:text-5xl lg:text-6xl font-light italic text-white leading-[1.06] mb-8"
            >
              {hasCustomStoryTitle ? (
                featuredStory?.title
              ) : (
                <>
                  Healing
                  <br />
                  <span className="not-italic">Projects.</span>
                </>
              )}
            </motion.h2>

            <motion.p
              initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              viewport={{ once: true, margin: "-80px" }}
              className="font-sans text-sm md:text-base text-zinc-400 leading-relaxed max-w-md mb-10 font-light"
            >
              {featuredStory?.excerpt ||
                "Life lately has felt like a collection of small, quiet turning points — moments that asked us to slow down, listen, and let the body speak what the mind had been too afraid to say."}
            </motion.p>

            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              viewport={{ once: true, margin: "-80px" }}
              className="flex flex-wrap items-center gap-x-8 gap-y-4"
            >
              <Link
                href={healingStoryHref}
                className="group inline-flex items-center gap-5 text-white hover:text-zinc-300 transition-colors duration-200 cursor-pointer py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <span className="font-sans text-[10px] tracking-[0.4em] uppercase font-bold">
                  Read the Story
                </span>
                <div className="w-8 h-[1px] bg-white group-hover:w-16 transition-all duration-250 ease-out" />
              </Link>

              <Link
                href="/healing-projects"
                className="font-sans text-[10px] tracking-[0.3em] uppercase text-zinc-400 hover:text-white transition-colors duration-200 cursor-pointer underline underline-offset-4 decoration-white/25 hover:decoration-white py-2"
              >
                All Stories
              </Link>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 7. FINAL BOOKING, WALK-IN & LOCATION MAP SPLIT BAND */}
      <section className="bg-zinc-950 py-24 md:py-32 px-6">
        <div className="max-w-7xl mx-auto border border-white/10 bg-black/85 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Conversion Copy, Hours & CTAs */}
          <div className="lg:col-span-6 p-8 sm:p-12 md:p-14 flex flex-col justify-center items-start gap-6 text-left">
            <StudioStatusBadge
              openTime={siteSettings?.openTime}
              closeTime={siteSettings?.closeTime}
              isTemporarilyClosed={siteSettings?.isTemporarilyClosed}
              closureReason={siteSettings?.closureReason}
              closedDays={siteSettings?.closedDays}
            />

            <span className="font-sans text-[10px] sm:text-xs tracking-[0.4em] uppercase text-zinc-400 font-medium">
              Walk-Ins Welcome &middot; Appointments Preferred
            </span>

            <h2 className="font-serif text-4xl sm:text-5xl font-light text-white leading-tight">
              Ready to Start <span className="italic">Your Piece?</span>
            </h2>

            <div className="flex flex-col gap-2.5 text-zinc-300 font-sans text-xs sm:text-sm tracking-wide">
              <a
                href={studioMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 hover:text-white transition-colors cursor-pointer group"
              >
                <MapPin size={15} className="text-emerald-400 shrink-0" />
                <span className="underline underline-offset-4 decoration-white/20 group-hover:decoration-white">
                  {studioAddress}
                </span>
              </a>
              <span className="inline-flex items-center gap-2.5 text-zinc-400">
                <Clock size={15} className="text-white/50 shrink-0" />
                <span>{studioHours}</span>
              </span>
            </div>

            <div className="mt-2 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 w-full">
              <Link
                href="/inquire"
                className="group inline-flex items-center justify-center gap-3.5 bg-white text-black px-8 py-4 min-h-[48px] font-sans text-[11px] tracking-[0.3em] uppercase font-bold hover:bg-zinc-200 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
              >
                <span>Book Your Session</span>
                <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform duration-200" />
              </Link>

              {whatsappDigits && (
                <a
                  href={`https://wa.me/${whatsappDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2.5 border border-white/25 px-6 py-4 min-h-[48px] text-white font-sans text-[11px] tracking-[0.25em] uppercase hover:border-white hover:bg-white/10 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
                >
                  <MessageCircle size={15} />
                  <span>WhatsApp</span>
                </a>
              )}
            </div>

            <a
              href={studioMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-2.5 text-zinc-400 hover:text-white transition-colors font-sans text-[10px] tracking-[0.35em] uppercase pt-1 cursor-pointer"
            >
              <span>Get Directions on Google Maps</span>
              <ExternalLink size={12} className="group-hover:translate-x-0.5 transition-transform" />
            </a>
          </div>

          {/* Right: Interactive Dark-Styled Studio Map */}
          <div className="lg:col-span-6 border-t lg:border-t-0 lg:border-l border-white/10">
            <StudioLocationMap
              settings={siteSettings}
              className="h-[340px] sm:h-[380px] lg:h-full lg:min-h-[460px]"
            />
          </div>
        </div>
      </section>

      {/* LIGHTBOX MODAL: THE WHITE CUBE GALLERY WITH TITLE, TAG, ARTIST & INQUIRE CTA */}
      <AnimatePresence>
        {selectedImage && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={selectedImage.title}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-[100] flex flex-col items-center justify-between bg-black/95 backdrop-blur-3xl px-6 py-6 md:py-10"
            onClick={() => setSelectedImage(null)}
          >
            {/* Top Bar */}
            <div
              className="w-full max-w-6xl flex justify-between items-center z-[110]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className="font-sans text-[9px] tracking-[0.4em] uppercase text-white/60">
                  Art Heals Portfolio
                </span>
              </div>

              <button
                type="button"
                aria-label="Close exhibition view"
                className="text-white/70 hover:text-white transition-colors cursor-pointer p-2.5 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full hover:bg-white/10 border border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                onClick={() => setSelectedImage(null)}
              >
                <X size={22} strokeWidth={1.5} />
              </button>
            </div>

            {/* High-Resolution Image Container */}
            <motion.div
              initial={shouldReduceMotion ? false : { scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={shouldReduceMotion ? undefined : { scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.25 }}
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
              initial={shouldReduceMotion ? false : { y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.08, duration: 0.25 }}
              className="w-full max-w-6xl bg-zinc-950/90 border border-white/15 p-5 md:p-8 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 z-[110] backdrop-blur-xl shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center flex-wrap gap-2.5">
                  <span className="text-emerald-300 font-sans text-[9px] tracking-[0.3em] uppercase font-bold bg-emerald-950/70 border border-emerald-500/30 px-3 py-1 rounded-full">
                    {selectedImage.category || "Custom Atelier Piece"}
                  </span>
                  {selectedImage.artist && (
                    <span className="text-zinc-400 font-sans text-xs">
                      Artist: <span className="text-white">{selectedImage.artist}</span>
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
                  className="w-full md:w-auto bg-white text-black px-8 py-4 min-h-[48px] rounded-xl font-sans text-xs tracking-widest uppercase font-bold hover:bg-zinc-200 transition-colors flex items-center justify-center gap-3 shadow-lg cursor-pointer"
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
