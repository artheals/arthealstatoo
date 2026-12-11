"use client";

import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowRight, Clock, ExternalLink, MapPin, MessageCircle } from "lucide-react";
import { useState, useEffect } from "react";
import StudioStatusBadge from "@/components/StudioStatusBadge";
import StudioLocationMap, { resolveStudioMapsUrl } from "@/components/StudioLocationMap";
import SelectedWorksCarousel, {
  type SelectedWorkCarouselItem,
} from "@/components/home/SelectedWorksCarousel";
import HealingStoriesCarousel from "@/components/home/HealingStoriesCarousel";
import MastersCarousel from "@/components/home/MastersCarousel";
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

const STATIC_SELECTED_WORKS: SelectedWorkCarouselItem[] = [
  { id: "s1", src: "/images/selected-works/heart.png", title: "Black & Grey Realism", category: "Realism" },
  { id: "s2", src: "/images/selected-works/hannya.png", title: "Neo-Traditional Mask", category: "Neo-Traditional" },
  { id: "s3", src: "/images/selected-works/hummingbird.png", title: "Fine Line Micro-Realism", category: "Fine Line" },
  { id: "s4", src: "/images/selected-works/eye.png", title: "Surrealist Vision", category: "Surrealism" },
  { id: "s5", src: "/images/selected-works/dragon.png", title: "Japanese Dragon", category: "Neo-Traditional" },
  { id: "s6", src: "/images/selected-works/flora.png", title: "Botanical Fine Line", category: "Fine Line" },
];

const STATIC_MASTERS = [
  { id: "01", name: "Erik", role: "Resident Master", image: "/images/artists/artist-1.png", specs: { focus: "Micro-Precision Realism", status: "Waitlist Only" } },
  { id: "02", name: "Valentina", role: "Senior Master", image: "/images/artists/artist-2.png", specs: { focus: "High-Contrast Blackwork", status: "Booking Q4" } },
  { id: "03", name: "Julian R.", role: "Neo-Traditional Specialist", image: "/images/artists/artist-3.png", specs: { focus: "Anatomical Vision", status: "Available" } },
];

export default function Home() {
  const shouldReduceMotion = useReducedMotion();

  const [allFeaturedWorks, setAllFeaturedWorks] = useState<SelectedWorkCarouselItem[]>([]);
  const [isLoadingWorks, setIsLoadingWorks] = useState(true);
  const [categoriesList, setCategoriesList] = useState<string[]>([]);
  const [masters, setMasters] = useState(STATIC_MASTERS);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [healingStories, setHealingStories] = useState<HealingProject[]>([]);

  const [heroBgImage, setHeroBgImage] = useState("/images/hero/stupa.jpg");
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
          setAllFeaturedWorks(
            sourceList.map((item, idx) => ({
              id: item._id,
              src: imageUrl(item.image_url || item.image, 900) || STATIC_SELECTED_WORKS[idx % STATIC_SELECTED_WORKS.length].src,
              title: item.title,
              category: item.categoryRef?.title || item.style || "Custom Style",
              artist: item.artist?.name,
              description: item.description,
            }))
          );
        } else {
          setAllFeaturedWorks(STATIC_SELECTED_WORKS);
        }
      })
      .catch(() => {
        setAllFeaturedWorks(STATIC_SELECTED_WORKS);
      })
      .finally(() => {
        setIsLoadingWorks(false);
      });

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

    // 5. Fetch latest published Healing Projects (up to 6) for Section 6 Story Carousel
    getAllHealingProjects()
      .then((stories) => {
        if (stories && stories.length > 0) {
          setHealingStories(stories.slice(0, 6));
        }
      })
      .catch(() => {});
  }, []);

  const studioAddress = siteSettings?.address || "Thamel, Kathmandu, Nepal";
  const studioHours = siteSettings?.hours || "10:00 – 20:00 Daily";
  const studioMapsUrl = resolveStudioMapsUrl(siteSettings);
  const whatsappDigits = siteSettings?.phone ? siteSettings.phone.replace(/[^0-9]/g, "") : "";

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

      {/* 3. SELECTED WORKS: RESPONSIVE GALLERY CAROUSEL + STYLE FILTERS + LIGHTBOX */}
      <SelectedWorksCarousel
        works={allFeaturedWorks}
        categories={categoriesList}
        isLoading={isLoadingWorks}
      />

      {/* 4. MEET THE MASTERS: RESPONSIVE ARTIST CAROUSEL */}
      <MastersCarousel masters={masters} />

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
              <div className="relative aspect-[3/4] md:aspect-[4/5] overflow-hidden border border-white/10 bg-zinc-900">
                <Image
                  src={studioBgImage}
                  alt="Art Heals Studio Interior in Kathmandu"
                  fill
                  sizes="(max-width: 1024px) 100vw, 55vw"
                  className="object-cover"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 6. HEALING PROJECTS: PERMANENT SECTION HEADER + EDITORIAL SPLIT CAROUSEL */}
      <HealingStoriesCarousel stories={healingStories} />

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
              <span className="inline-flex items-center gap-2.5">
                <MapPin size={15} className="text-emerald-400 shrink-0" />
                <span>{studioAddress}</span>
              </span>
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
              <span>Get Directions</span>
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
    </div>
  );
}
