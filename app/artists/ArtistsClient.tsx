"use client";

import { motion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { imageUrl, type Artist } from "@/lib/supabase/queries";

interface ArtistsClientProps {
  artists: Artist[];
  staticImages: Record<string, string>;
  staticOrigins: Record<string, string>;
}

export default function ArtistsClient({ artists, staticImages, staticOrigins }: ArtistsClientProps) {
  return (
    <div className="max-w-screen-xl mx-auto px-6 pt-28 md:pt-36 pb-16 md:pb-24 flex flex-col gap-16 md:gap-32">
      <section className="text-center max-w-3xl mx-auto flex flex-col gap-8">
        <span className="font-sans text-[10px] tracking-[0.4em] uppercase text-white/40">
          The Artists.
        </span>
        <h1 className="text-5xl md:text-7xl font-serif">
          The <span className="italic">Artists.</span>
          <span className="sr-only">Fine Art Tattooist in Kathmandu — World-Class Artisans</span>
        </h1>
        <p className="text-white/60 font-sans text-lg font-light leading-relaxed">
          Get to know the artists behind the ink. Each one brings a unique style and years of dedicated experience.
        </p>
      </section>

      <section className="flex flex-col gap-20 lg:gap-40">
        {artists.map((artist, i) => {
          const imgSrc = staticImages[artist._id]
            ? staticImages[artist._id]
            : imageUrl(artist.avatar_url || artist.avatar, 800);

          const origin = staticOrigins[artist._id] ?? "Kathmandu Residency";

          return (
            <motion.div
              key={artist._id}
              initial={{ opacity: 0, y: 25 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
              viewport={{ once: true, margin: "-100px" }}
              className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-20 items-center"
            >
              <div
                className={`relative aspect-[4/3] lg:aspect-square overflow-hidden bg-white/5 ${
                  i % 2 !== 0 ? "lg:order-2" : ""
                }`}
              >
                <Image
                  src={imgSrc}
                  alt={artist.name}
                  fill
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="object-cover grayscale hover:grayscale-0 transition-all duration-300 ease-out"
                />
              </div>

              <div
                className={`flex flex-col gap-6 lg:gap-8 ${i % 2 !== 0 ? "lg:order-1" : ""}`}
              >
                <div className="flex flex-col gap-2">
                  <span className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                    {origin} &bull; {artist.specialty}
                  </span>
                  <h2 className="text-3xl md:text-5xl lg:text-6xl font-serif">{artist.name}</h2>
                </div>

                {artist.bio && (
                  <p className="text-white/60 text-base lg:text-xl font-light leading-relaxed border-l border-white/10 pl-4 md:pl-10 italic">
                    {artist.bio}
                  </p>
                )}

                {artist.instagram && (
                  <a
                    href={
                      /^https?:\/\//i.test(artist.instagram)
                        ? artist.instagram
                        : `https://instagram.com/${artist.instagram.replace(/^@/, "")}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="self-start font-sans text-[10px] tracking-[0.4em] uppercase text-white/40 hover:text-white transition-colors"
                  >
                    {artist.instagram}
                  </a>
                )}

                <Link
                  href={`/gallery?artist=${encodeURIComponent(artist.name)}`}
                  className="self-start font-sans text-[10px] tracking-[0.4em] uppercase border-b border-white/20 pb-2 hover:text-white hover:border-white transition-all cursor-pointer"
                >
                  View Portfolio
                </Link>
              </div>
            </motion.div>
          );
        })}
      </section>
    </div>
  );
}
