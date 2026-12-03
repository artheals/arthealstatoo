"use client";

import { motion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { ShieldCheck, Sparkles, Zap, Dna } from "lucide-react";

import { useState, useEffect } from "react";
import { getSiteSettings, imageUrl, type SiteSettings } from "@/lib/supabase/queries";

export default function StudioPage() {
  const [settings, setSettings] = useState<SiteSettings | null>(null);

  useEffect(() => {
    getSiteSettings().then((data) => {
      if (data) setSettings(data);
    }).catch(() => {});
  }, []);

  const studioName = settings?.studioName || "Art Heals Tattoo & Gallery";
  const address = settings?.address || "Thamel, Kathmandu, Nepal";
  const hours = settings?.hours || "10:00 – 20:00 DAILY";
  const mapsUrl = settings?.googleMapsUrl || "https://www.google.com/maps/dir//Art+Heals.+Tattoo+and+Gallery,+Thamel+Bhagwati+Marg,+Kathmandu+44600,+Nepal/@27.7147954,85.3113644,17z";

  const workstationSrc =
    settings?.studio_page_workstation_image_url || settings?.studioPageWorkstationImage;
  const interiorSrc =
    settings?.studio_page_interior_image_url || settings?.studioPageInteriorImage;

  const images = [
    workstationSrc
      ? imageUrl(workstationSrc, 1200)
      : "/images/studio/sanctuary-architectural.png",
    interiorSrc ? imageUrl(interiorSrc, 1200) : "/images/hero.png",
  ];

  return (
    <div className="flex flex-col gap-16 md:gap-32 pb-16 md:pb-32">
      {/* Studio Header */}
      <section className="max-w-screen-xl mx-auto px-6 pt-28 md:pt-36 flex flex-col gap-12 text-center lg:text-left">
        <div className="flex flex-col gap-6">
          <span className="font-sans text-[10px] tracking-[0.4em] uppercase text-white/40 block">Come See the Space.</span>
          <h1 className="text-5xl md:text-8xl font-serif leading-tight">
            The <span className="italic">Studio.</span>
            <span className="sr-only">Best Tattoo Studio in Kathmandu, Nepal — Premium Tattoo Studio</span>
          </h1>
        </div>
        <p className="font-sans text-xl md:text-2xl text-white/60 font-light leading-relaxed max-w-3xl">
          A clean, comfortable studio built for one thing — making great tattoos. Good lighting, great music, and artists who love what they do.
        </p>
      </section>

      {/* Philosophy Grid */}
      <section className="max-w-screen-xl mx-auto px-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
        {[
          { icon: <ShieldCheck className="text-white/40" />, title: "Studio Standards", desc: "Everything is single-use and autoclave-sterilized. We follow the strictest hygiene standards — your safety is never a compromise." },
          { icon: <Zap className="text-white/40" />, title: "Quality Equipment", desc: "We work with the best machines in the game — Bishop, FK Irons — for clean lines and smooth shading every time." },
          { icon: <Dna className="text-white/40" />, title: "Premium Inks", desc: "Vegan-friendly, lab-tested pigments that heal beautifully and hold their colour for years to come." },
          { icon: <Sparkles className="text-white/40" />, title: "The Space", desc: "Air-filtered, sound-controlled, and designed for your comfort. This is where we do our best work." }
        ].map((item, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="p-10 border border-white/5 bg-white/[0.02] flex flex-col gap-6"
          >
            {item.icon}
            <div>
              <h4 className="text-xl font-serif mb-2">{item.title}</h4>
              <p className="text-sm text-white/40 leading-relaxed font-light">{item.desc}</p>
            </div>
          </motion.div>
        ))}
      </section>

      {/* Visual Showcase */}
      <section className="max-w-screen-xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
        <div className="relative overflow-hidden group h-[300px] md:h-[600px]">
          <Image
            src={images[1]}
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            alt="Studio Interior"
            className="object-cover grayscale group-hover:scale-105 transition-transform duration-1000 chromatic-hover"
          />
          <div className="absolute inset-0 bg-black/40 p-6 md:p-12 flex items-end">
            <p className="font-serif text-xl md:text-3xl italic text-white">The Studio</p>
          </div>
        </div>
        <div className="flex flex-col gap-6 md:gap-8">
          <div className="relative h-[200px] md:flex-1 md:h-auto md:min-h-[250px] overflow-hidden group">
            <Image
              src={images[0]}
              fill
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 25vw"
              alt="Master Setup"
              className="object-cover grayscale group-hover:scale-105 transition-transform duration-1000 chromatic-hover"
            />
            <div className="absolute inset-0 bg-black/40 p-6 md:p-8 flex items-end">
              <p className="font-serif text-lg md:text-xl italic text-white/80">The Workstation</p>
            </div>
          </div>
          <div className="bg-white/5 p-8 md:p-12 flex flex-col justify-center gap-4 md:gap-6 border-l border-white/10">
            <h4 className="font-sans text-[10px] tracking-[0.4em] uppercase text-white/40">Standard</h4>
            <p className="font-serif text-lg md:text-2xl text-white/70">Great lighting, clean air, and a calm environment — designed so we can focus on making your tattoo perfect.</p>
          </div>
        </div>
      </section>

      {/* Map Section */}
      <section className="max-w-screen-xl mx-auto px-6 flex flex-col gap-8 md:gap-12">
        <div className="flex flex-col gap-4">
          <span className="font-sans text-[10px] tracking-[0.4em] uppercase text-white/40">Find Us</span>
          <h2 className="text-3xl md:text-4xl font-serif text-white">The Studio.</h2>
          <p className="text-white/40 font-light max-w-xl italic text-sm md:text-base">Thamel, Kathmandu. Walk-ins welcome, appointments recommended.</p>
        </div>

        <div className="relative w-full flex flex-col md:block">
          <div className="relative w-full h-[300px] md:h-[500px] rounded-2xl md:rounded-3xl overflow-hidden border border-white/10 group">
            <iframe
              title="Art Heals Studio Location on Google Maps"
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3532.0805!2d85.3113644!3d27.7147954!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x39eb196ba72e8781%3A0xf99aa98b83f6a0b5!2sArt%20Heals.%20Tattoo%20and%20Gallery!5e0!3m2!1sen!2snp!4v1712025600000!5m2!1sen!2snp"
              width="100%"
              height="100%"
              style={{ border: 0, filter: 'grayscale(1) invert(0.9) contrast(1.2)' }}
              allowFullScreen={true}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="opacity-60 group-hover:opacity-100 transition-opacity duration-1000"
            />
          </div>

          <div className="relative mt-6 md:mt-0 md:absolute md:top-8 md:right-8 pro-glass p-6 md:p-8 rounded-2xl md:max-w-xs flex flex-col gap-4 md:gap-6">
            <div className="flex flex-col gap-2">
              <span className="font-sans text-[9px] tracking-widest uppercase text-white/40">Studio Address</span>
              <p className="font-serif text-base md:text-lg text-white leading-snug">{studioName} — {address}</p>
            </div>
            <div className="flex flex-col gap-2">
              <span className="font-sans text-[9px] tracking-widest uppercase text-white/40">Opening Hours</span>
              <p className="font-sans text-xs text-white/60 tracking-widest uppercase">{hours}</p>
            </div>
            <Link
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-white text-black text-[9px] font-bold tracking-[0.2em] uppercase py-4 rounded-full text-center hover:bg-white/90 transition-colors cursor-pointer"
            >
              Find Us on Maps
            </Link>
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section className="text-center py-12 md:py-20 px-6 flex flex-col items-center gap-6 md:gap-10">
        <h2 className="text-3xl md:text-4xl font-serif text-white">Ready to Get Inked?</h2>
        <p className="text-white/40 max-w-xl font-light text-sm md:text-base italic">Walk-ins are always welcome. For larger custom pieces, we recommend booking ahead so we can give your idea the time it deserves.</p>
        <Link href="/inquire" className="font-sans text-[10px] tracking-[0.5em] uppercase text-white/60 hover:text-white border-b border-white/20 pb-2 transition-all cursor-pointer">Book a Session</Link>
      </section>
    </div>
  );
}
