"use client";

import { motion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { imageUrl, type HealingProject } from "@/lib/supabase/queries";

interface HealingProjectsClientProps {
  projects: HealingProject[];
}

export default function HealingProjectsClient({ projects }: HealingProjectsClientProps) {
  return (
    <div className="max-w-screen-xl mx-auto px-6 pt-28 md:pt-36 pb-16 md:pb-24 flex flex-col gap-16 md:gap-24">
      {/* Header */}
      <section className="text-center max-w-3xl mx-auto flex flex-col gap-8">
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="font-sans text-[10px] tracking-[0.4em] uppercase text-white/40"
        >
          The Atelier Journal
        </motion.span>
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-5xl md:text-7xl font-serif"
        >
          Healing <span className="italic">Projects.</span>
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="text-white/60 font-sans text-lg font-light leading-relaxed"
        >
          Stories from the studio — the art, the process, and the people behind the ink.
        </motion.p>
      </section>

      {/* Stories List */}
      <section className="flex flex-col gap-16 md:gap-24">
        {projects.map((project, i) => {
          const coverImg = imageUrl(
            project.coverImage || project.cover_image_url,
            1200
          );

          return (
            <motion.div
              key={project._id}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: i * 0.1 }}
              viewport={{ once: true }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-center border-b border-white/10 pb-16"
            >
              <div className="lg:col-span-6 relative aspect-[16/10] overflow-hidden bg-white/5 rounded-sm group">
                <Image
                  src={coverImg}
                  alt={project.title}
                  fill
                  className="object-cover group-hover:scale-105 transition-transform duration-1000"
                />
              </div>

              <div className="lg:col-span-6 flex flex-col justify-center gap-6">
                {project.subtitle && (
                  <span className="font-sans text-[10px] tracking-[0.4em] uppercase text-white/40">
                    {project.subtitle}
                  </span>
                )}
                <h2 className="font-serif text-3xl md:text-4xl italic text-white leading-tight">
                  {project.title}
                </h2>
                {project.excerpt && (
                  <p className="text-white/60 font-sans text-sm md:text-base font-light leading-relaxed">
                    {project.excerpt}
                  </p>
                )}
                <Link
                  href="/inquire"
                  className="group inline-flex items-center gap-4 text-white hover:text-white/60 transition-colors self-start mt-2"
                >
                  <span className="font-sans text-[10px] tracking-[0.4em] uppercase font-bold">
                    Read Story
                  </span>
                  <div className="w-8 h-[1px] bg-white group-hover:w-16 transition-all duration-500" />
                </Link>
              </div>
            </motion.div>
          );
        })}
      </section>
    </div>
  );
}
