import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Calendar } from "lucide-react";
import {
  getAllHealingProjects,
  getHealingProjectBySlug,
  imageUrl,
  type HealingProject,
} from "@/lib/supabase/queries";
import {
  STATIC_HEALING_PROJECTS,
  extractHealingParagraphs,
} from "@/lib/healing-content";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function resolveStory(slug: string): Promise<{
  story: HealingProject | null;
  related: HealingProject[];
}> {
  const [liveStory, allLive] = await Promise.all([
    getHealingProjectBySlug(slug),
    getAllHealingProjects(),
  ]);

  const pool = allLive.length > 0 ? allLive : STATIC_HEALING_PROJECTS;
  const story =
    liveStory ??
    pool.find((p) => p.slug?.current === slug) ??
    STATIC_HEALING_PROJECTS.find((p) => p.slug?.current === slug) ??
    null;

  const related = pool
    .filter((p) => p.slug?.current && p.slug.current !== slug)
    .slice(0, 2);

  return { story, related };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { story } = await resolveStory(slug);

  if (!story) {
    return {
      title: "Story Not Found | Art Heals Tattoo Studio",
    };
  }

  const cover = imageUrl(story.coverImage || story.cover_image_url, 1200);

  return {
    title: `${story.title} | Healing Projects — Art Heals Kathmandu`,
    description:
      story.excerpt ||
      "Editorial tattoo healing story from Art Heals Tattoo Studio & Gallery in Kathmandu, Nepal.",
    openGraph: {
      title: `${story.title} | Art Heals Tattoo Studio`,
      description: story.excerpt || undefined,
      images: cover ? [{ url: cover, alt: story.title }] : undefined,
      type: "article",
    },
  };
}

function formatStoryDate(iso?: string): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default async function HealingProjectStoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { story, related } = await resolveStory(slug);

  if (!story) {
    notFound();
  }

  const coverSrc = imageUrl(story.coverImage || story.cover_image_url, 1600);
  const paragraphs = extractHealingParagraphs(story.content);
  const formattedDate = formatStoryDate(story.publishedAt);

  return (
    <article className="bg-black text-white pt-28 md:pt-36 pb-24">
      <div className="max-w-4xl mx-auto px-6">
        {/* Back to Journal */}
        <Link
          href="/healing-projects"
          className="group inline-flex items-center gap-3 text-zinc-400 hover:text-white transition-colors duration-200 font-sans text-[10px] tracking-[0.35em] uppercase mb-10 py-2 min-h-[44px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <ArrowLeft
            size={14}
            className="group-hover:-translate-x-1 transition-transform duration-200"
          />
          <span>Back to Healing Projects</span>
        </Link>

        {/* Story Header */}
        <header className="flex flex-col gap-6 mb-10 md:mb-14">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-sans text-[10px] tracking-[0.35em] uppercase text-zinc-400">
            <span>{story.subtitle || "The Atelier Journal"}</span>
            {formattedDate && (
              <>
                <span aria-hidden="true" className="text-white/20">
                  &bull;
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar size={12} className="text-white/40" />
                  <time dateTime={story.publishedAt}>{formattedDate}</time>
                </span>
              </>
            )}
          </div>

          <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl font-light italic text-white leading-[1.08]">
            {story.title}
          </h1>

          {story.excerpt && (
            <p className="font-sans text-base sm:text-lg md:text-xl text-zinc-300 font-light leading-relaxed max-w-3xl">
              {story.excerpt}
            </p>
          )}
        </header>

        {/* Framed Cover Photography */}
        <div className="relative aspect-[16/10] w-full overflow-hidden border border-white/10 bg-zinc-950 mb-12 md:mb-16">
          <Image
            src={coverSrc}
            alt={story.title}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 896px"
            className="object-cover"
          />
        </div>

        {/* Full Story Body */}
        {paragraphs.length > 0 && (
          <div className="max-w-2xl mx-auto flex flex-col gap-7 mb-16 md:mb-20">
            {paragraphs.map((para, idx) => (
              <p
                key={idx}
                className="font-sans text-base md:text-[17px] text-zinc-300 font-light leading-[1.85]"
              >
                {para}
              </p>
            ))}
          </div>
        )}

        {/* Respectful Story-to-Booking CTA */}
        <section className="border border-white/10 bg-zinc-950/90 px-6 sm:px-10 md:px-14 py-12 md:py-14 text-center flex flex-col items-center gap-5">
          <span className="font-sans text-[10px] tracking-[0.4em] uppercase text-zinc-400">
            Private Consultations &middot; Kathmandu
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl font-light text-white">
            Start Your Own <span className="italic">Healing Piece.</span>
          </h2>
          <p className="font-sans text-sm md:text-base text-zinc-400 font-light leading-relaxed max-w-xl">
            Whether covering a scar, honoring a memory, or marking a new chapter, our artists design every piece in a calm, sterile, judgment-free sanctuary.
          </p>
          <div className="mt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3.5 w-full sm:w-auto">
            <Link
              href="/inquire"
              className="group inline-flex items-center justify-center gap-3 bg-white text-black px-8 py-4 min-h-[48px] font-sans text-[11px] tracking-[0.3em] uppercase font-bold hover:bg-zinc-200 transition-colors duration-200 cursor-pointer"
            >
              <span>Book a Consultation</span>
              <ArrowRight
                size={14}
                className="group-hover:translate-x-1 transition-transform duration-200"
              />
            </Link>
            <Link
              href="/gallery"
              className="inline-flex items-center justify-center gap-3 border border-white/25 px-7 py-4 min-h-[48px] text-white font-sans text-[11px] tracking-[0.3em] uppercase hover:border-white hover:bg-white/10 transition-colors duration-200 cursor-pointer"
            >
              <span>Browse Gallery</span>
            </Link>
          </div>
        </section>

        {/* Related Stories */}
        {related.length > 0 && (
          <section className="mt-20 pt-14 border-t border-white/10">
            <div className="flex items-center justify-between gap-4 mb-8">
              <span className="font-sans text-[10px] tracking-[0.4em] uppercase text-zinc-400">
                More from Healing Projects
              </span>
              <Link
                href="/healing-projects"
                className="font-sans text-[10px] tracking-[0.3em] uppercase text-white/70 hover:text-white transition-colors cursor-pointer"
              >
                View All &rarr;
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {related.map((item) => {
                const href = `/healing-projects/${item.slug.current}`;
                const img = imageUrl(item.coverImage || item.cover_image_url, 800);
                return (
                  <Link
                    key={item._id}
                    href={href}
                    className="group flex flex-col gap-4 border border-white/10 bg-zinc-950/60 hover:border-white/25 transition-colors p-4 cursor-pointer"
                  >
                    <div className="relative aspect-[16/10] overflow-hidden bg-black">
                      <Image
                        src={img}
                        alt={item.title}
                        fill
                        sizes="(max-width: 768px) 100vw, 420px"
                        className="object-cover group-hover:scale-[1.02] transition-transform duration-300 ease-out"
                      />
                    </div>
                    <div className="flex flex-col gap-2 px-1 pb-1">
                      {item.subtitle && (
                        <span className="font-sans text-[9px] tracking-[0.35em] uppercase text-zinc-400">
                          {item.subtitle}
                        </span>
                      )}
                      <h3 className="font-serif text-2xl italic text-white group-hover:text-zinc-200 transition-colors">
                        {item.title}
                      </h3>
                      {item.excerpt && (
                        <p className="font-sans text-xs text-zinc-400 font-light line-clamp-2 leading-relaxed">
                          {item.excerpt}
                        </p>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </article>
  );
}
