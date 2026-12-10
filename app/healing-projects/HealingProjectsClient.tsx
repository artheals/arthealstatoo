"use client";

import { useState, useMemo, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { imageUrl, type HealingProject } from "@/lib/supabase/queries";

interface HealingProjectsClientProps {
  projects: HealingProject[];
}

const ARCHIVE_PAGE_SIZE = 6;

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

  if (windowStart > 2) {
    items.push("ellipsis-left");
  }

  for (let p = windowStart; p <= windowEnd; p += 1) {
    items.push(p);
  }

  if (windowEnd < totalPages - 1) {
    items.push("ellipsis-right");
  }

  items.push(totalPages);
  return items;
}

export default function HealingProjectsClient({ projects }: HealingProjectsClientProps) {
  const shouldReduceMotion = useReducedMotion();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const archiveSectionRef = useRef<HTMLElement | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const rawPageParam = searchParams.get("page") || "1";
  const parsedUrlPage = Number.parseInt(rawPageParam, 10);
  const urlPage = Number.isFinite(parsedUrlPage) && parsedUrlPage >= 1 ? parsedUrlPage : 1;

  // Keep immediate UI responsiveness synced cleanly to URL ?page= param
  const [pageState, setPageState] = useState<{ urlParam: string; value: number }>({
    urlParam: rawPageParam,
    value: urlPage,
  });
  const requestedPage = pageState.urlParam === rawPageParam ? pageState.value : urlPage;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const filteredProjects = useMemo(() => {
    if (!normalizedQuery) return projects;
    return projects.filter((p) => {
      const hay = `${p.title} ${p.subtitle || ""} ${p.excerpt || ""}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [projects, normalizedQuery]);

  const archivePool = isSearching ? filteredProjects : projects.slice(1);
  const totalPages = Math.max(1, Math.ceil(archivePool.length / ARCHIVE_PAGE_SIZE));
  const currentPage = Math.max(1, Math.min(totalPages, requestedPage));

  // Lead Story hero displays cleanly on Page 1 (omitted on Page 2+ and during search)
  const leadStory =
    !isSearching && currentPage === 1 && projects.length > 0 ? projects[0] : null;

  const startIndex = (currentPage - 1) * ARCHIVE_PAGE_SIZE;
  const endIndex = Math.min(archivePool.length, startIndex + ARCHIVE_PAGE_SIZE);
  const visibleArchive = archivePool.slice(startIndex, endIndex);
  const paginationItems = buildPaginationItems(currentPage, totalPages);

  const updateUrlPage = (nextPage: number) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextPage <= 1) {
      params.delete("page");
    } else {
      params.set("page", String(nextPage));
    }
    const queryString = params.toString();
    const targetUrl = queryString ? `${pathname}?${queryString}` : pathname;
    router.replace(targetUrl, { scroll: false });
  };

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (clamped === currentPage) return;

    setPageState({ urlParam: rawPageParam, value: clamped });
    updateUrlPage(clamped);

    archiveSectionRef.current?.scrollIntoView({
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

  const getStoryHref = (project: HealingProject) =>
    project.slug?.current
      ? `/healing-projects/${project.slug.current}`
      : "/healing-projects";

  return (
    <div className="max-w-screen-xl mx-auto px-6 pt-28 md:pt-36 pb-16 md:pb-24 flex flex-col gap-16 md:gap-20">
      {/* Header */}
      <section className="text-center max-w-3xl mx-auto flex flex-col gap-6">
        <motion.span
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          className="font-sans text-[10px] tracking-[0.4em] uppercase text-zinc-400"
        >
          The Atelier Journal
        </motion.span>
        <motion.h1
          initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="text-5xl md:text-7xl font-serif text-white leading-tight"
        >
          Healing <span className="italic">Projects.</span>
        </motion.h1>
        <motion.p
          initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08, duration: 0.4 }}
          className="text-zinc-400 font-sans text-base md:text-lg font-light leading-relaxed"
        >
          Stories from our Kathmandu studio — scar transformations, memorials, studio reflections, and the people behind the ink.
        </motion.p>

        {/* Search Bar (automatically appears when studio has 4+ stories) */}
        {projects.length >= 4 && (
          <div className="mt-2 max-w-md w-full mx-auto relative">
            <Search
              size={15}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none"
            />
            <input
              type="search"
              aria-label="Search healing project stories"
              placeholder="Search stories, themes, or dates..."
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full min-h-[44px] bg-zinc-950 border border-white/15 rounded-full pl-11 pr-10 py-2.5 text-sm font-sans text-white placeholder:text-zinc-500 outline-none focus:border-white/40 transition-colors"
            />
            {isSearching && (
              <button
                type="button"
                aria-label="Clear story search"
                onClick={() => handleSearchChange("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}
      </section>

      {/* Featured Lead Story (#1 Latest — Page 1 only) */}
      {leadStory && (
        <motion.article
          initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center border-y border-white/10 py-12 md:py-16"
        >
          <Link
            href={getStoryHref(leadStory)}
            className="lg:col-span-7 relative aspect-[16/10] overflow-hidden bg-zinc-950 border border-white/10 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <Image
              src={imageUrl(leadStory.coverImage || leadStory.cover_image_url, 1400)}
              alt={leadStory.title}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 58vw"
              className="object-cover group-hover:scale-[1.02] transition-transform duration-300 ease-out"
            />
          </Link>

          <div className="lg:col-span-5 flex flex-col justify-center gap-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-sans text-[9px] tracking-[0.3em] uppercase font-bold px-3 py-1 rounded-full bg-white/10 text-white border border-white/15">
                Latest Story
              </span>
              {leadStory.subtitle && (
                <span className="font-sans text-[10px] tracking-[0.3em] uppercase text-zinc-400">
                  {leadStory.subtitle}
                </span>
              )}
            </div>

            <h2 className="font-serif text-3xl sm:text-4xl md:text-5xl italic text-white leading-[1.1]">
              <Link
                href={getStoryHref(leadStory)}
                className="hover:text-zinc-300 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:underline"
              >
                {leadStory.title}
              </Link>
            </h2>

            {leadStory.excerpt && (
              <p className="text-zinc-400 font-sans text-sm md:text-base font-light leading-relaxed">
                {leadStory.excerpt}
              </p>
            )}

            <Link
              href={getStoryHref(leadStory)}
              className="group inline-flex items-center gap-4 text-white hover:text-zinc-300 transition-colors duration-200 self-start mt-1 py-2 min-h-[44px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <span className="font-sans text-[10px] tracking-[0.4em] uppercase font-bold">
                Read Story
              </span>
              <div className="w-8 h-[1px] bg-white group-hover:w-16 transition-all duration-300" />
            </Link>
          </div>
        </motion.article>
      )}

      {/* Editorial Archive Grid (Paginated 6 per page) */}
      {(visibleArchive.length > 0 || isSearching) && (
        <section ref={archiveSectionRef} className="flex flex-col gap-10 scroll-mt-28">
          <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-white/10 pb-4">
            <h2 className="font-serif text-2xl md:text-3xl text-white font-light">
              {isSearching ? (
                <>
                  Search Results{" "}
                  <span className="italic text-zinc-400">({archivePool.length})</span>
                </>
              ) : (
                <>
                  Journal <span className="italic text-zinc-400">Archive</span>
                </>
              )}
            </h2>
            <span className="font-sans text-[10px] tracking-[0.3em] uppercase text-zinc-400 tabular-nums">
              {totalPages > 1
                ? `Showing ${startIndex + 1}–${endIndex} of ${archivePool.length} · Page ${currentPage} of ${totalPages}`
                : `${archivePool.length} ${archivePool.length === 1 ? "Story" : "Stories"}`}
            </span>
          </div>

          {visibleArchive.length === 0 ? (
            <div className="py-16 px-6 text-center border border-dashed border-white/15 flex flex-col items-center gap-4">
              <p className="font-sans text-sm text-zinc-400">
                No healing stories matched &ldquo;{searchQuery}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => handleSearchChange("")}
                className="font-sans text-[10px] tracking-[0.35em] uppercase text-white underline underline-offset-4 hover:text-zinc-300 cursor-pointer py-2"
              >
                Show All Stories
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-14">
              {visibleArchive.map((project, i) => {
                const coverImg = imageUrl(
                  project.coverImage || project.cover_image_url,
                  1000
                );
                const storyHref = getStoryHref(project);

                return (
                  <motion.article
                    key={project._id}
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: Math.min((i % 2) * 0.05, 0.1) }}
                    className="flex flex-col gap-5 border-b border-white/10 pb-10"
                  >
                    <Link
                      href={storyHref}
                      className="relative aspect-[16/10] w-full overflow-hidden bg-zinc-950 border border-white/10 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                    >
                      <Image
                        src={coverImg}
                        alt={project.title}
                        fill
                        sizes="(max-width: 768px) 100vw, 50vw"
                        loading="lazy"
                        className="object-cover group-hover:scale-[1.02] transition-transform duration-300 ease-out"
                      />
                    </Link>

                    <div className="flex flex-col gap-3 flex-1 justify-between">
                      <div className="flex flex-col gap-3">
                        {project.subtitle && (
                          <span className="font-sans text-[10px] tracking-[0.35em] uppercase text-zinc-400">
                            {project.subtitle}
                          </span>
                        )}
                        <h3 className="font-serif text-2xl md:text-3xl italic text-white leading-snug">
                          <Link
                            href={storyHref}
                            className="hover:text-zinc-300 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:underline"
                          >
                            {project.title}
                          </Link>
                        </h3>
                        {project.excerpt && (
                          <p className="text-zinc-400 font-sans text-sm font-light leading-relaxed line-clamp-3">
                            {project.excerpt}
                          </p>
                        )}
                      </div>

                      <Link
                        href={storyHref}
                        className="group inline-flex items-center gap-4 text-white hover:text-zinc-300 transition-colors duration-200 self-start pt-2 min-h-[44px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                      >
                        <span className="font-sans text-[10px] tracking-[0.4em] uppercase font-bold">
                          Read Story
                        </span>
                        <div className="w-7 h-[1px] bg-white group-hover:w-14 transition-all duration-300" />
                      </Link>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}

          {/* Numbered Editorial Pagination Bar */}
          {totalPages > 1 && (
            <nav
              aria-label="Healing Projects pagination"
              className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4"
            >
              <span className="font-mono text-[11px] tracking-widest uppercase text-zinc-500 tabular-nums">
                Page {currentPage} of {totalPages}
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
      )}

      {/* Closing Consultation CTA */}
      <section className="border border-white/10 bg-zinc-950/80 px-8 py-14 md:py-16 text-center flex flex-col items-center gap-5">
        <span className="font-sans text-[10px] tracking-[0.4em] uppercase text-zinc-400">
          Scar Cover-Ups &middot; Memorials &middot; Personal Milestones
        </span>
        <h2 className="font-serif text-3xl md:text-5xl font-light text-white">
          Have a Story <span className="italic">Worth Carrying?</span>
        </h2>
        <p className="text-zinc-400 font-sans text-sm md:text-base font-light max-w-xl leading-relaxed">
          Book a private consultation with our resident artists in Kathmandu to design a piece with care, sensitivity, and precision.
        </p>
        <Link
          href="/inquire"
          className="mt-2 group inline-flex items-center justify-center gap-3.5 bg-white text-black px-8 py-4 min-h-[48px] font-sans text-[11px] tracking-[0.3em] uppercase font-bold hover:bg-zinc-200 transition-colors duration-200 cursor-pointer"
        >
          <span>Book a Consultation</span>
          <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform duration-200" />
        </Link>
      </section>
    </div>
  );
}
