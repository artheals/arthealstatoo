"use client";

import Image from "next/image";
import Link from "next/link";
import { Camera, ExternalLink, Mail, MapPin, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { getSiteSettings, type SiteSettings } from "@/lib/supabase/queries";
import { resolveStudioMapsUrl } from "@/components/StudioLocationMap";

import StudioStatusBadge from "./StudioStatusBadge";

export default function Footer({
  initialSettings,
}: {
  initialSettings?: SiteSettings | null;
} = {}) {
  const [fetchedSettings, setFetchedSettings] = useState<SiteSettings | null>(null);
  const settings = initialSettings !== undefined ? initialSettings : fetchedSettings;

  useEffect(() => {
    if (initialSettings !== undefined) return;
    getSiteSettings().then((data) => {
      if (data) setFetchedSettings(data);
    }).catch(() => {});
  }, [initialSettings]);

  const studioName = settings?.studioName || "Art Heals Tattoo Studio";
  const tagline = settings?.tagline || "Tattoo Studio & Gallery — Kathmandu, Nepal. Walk-ins & Appointments.";
  const address = settings?.address || "Thamel, Kathmandu, Nepal";
  const hours = settings?.hours || "10:00 – 20:00 Daily";
  const instagram = settings?.instagram || "https://instagram.com/artheals_tattooandgallery";
  const email = settings?.email || "Artheals.111@gmail.com";
  const phone = settings?.phone ? settings.phone.replace(/[^0-9]/g, "") : "";
  const mapsUrl = resolveStudioMapsUrl(settings);

  return (
    <footer className="bg-black border-t border-white/5 py-12 md:py-24 px-6">
      <div className="max-w-screen-2xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-12 md:gap-20">
        {/* Brand */}
        <div className="flex flex-col gap-8">
          <div className="w-36 h-[135px] relative opacity-95 hover:opacity-100 transition-opacity duration-500">
            <Image
              src="/images/branding/logo.png"
              alt={studioName}
              fill
              sizes="160px"
              className="object-contain object-left"
            />
          </div>
          <StudioStatusBadge
            openTime={settings?.openTime}
            closeTime={settings?.closeTime}
            isTemporarilyClosed={settings?.isTemporarilyClosed}
            closureReason={settings?.closureReason}
            closedDays={settings?.closedDays}
          />
          <p className="font-sans text-[11px] tracking-widest uppercase text-white/40 leading-relaxed max-w-[200px]">
            {tagline}
          </p>
        </div>

        {/* Explore */}
        <div className="flex flex-col gap-8">
          <span className="font-sans text-[10px] tracking-[0.3em] uppercase text-white/60">Explore</span>
          <div className="flex flex-col gap-3 font-sans text-xs tracking-widest text-white/40 uppercase">
             <Link href="/gallery" className="hover:text-white cursor-pointer">Gallery</Link>
             <Link href="/artists" className="hover:text-white cursor-pointer">Artists</Link>
             <Link href="/studio" className="hover:text-white cursor-pointer">The Studio</Link>
             <Link href="/healing-projects" className="hover:text-white cursor-pointer">Healing Projects</Link>
             <Link href="/aftercare" className="hover:text-white cursor-pointer">Aftercare Guide</Link>
             <Link href="/inquire" className="hover:text-white cursor-pointer">Book a Session</Link>
          </div>
        </div>

        {/* Studio Communication */}
        <div className="flex flex-col gap-8">
          <span className="font-sans text-[10px] tracking-[0.3em] uppercase text-white/60">Connect</span>
          <div className="flex gap-6 text-white/40 mb-2">
            <Link href={instagram} target="_blank" className="cursor-pointer"><Camera className="hover:text-white transition-colors" size={20} /></Link>
            {phone && (
              <a href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer" className="cursor-pointer">
                <MessageCircle className="hover:text-white transition-colors" size={20} />
              </a>
            )}

            <Link href={`mailto:${email}`} className="cursor-pointer"><Mail className="hover:text-white transition-colors" size={20} /></Link>
          </div>
          <div className="flex flex-col gap-3 text-white/40 text-[10px] font-sans uppercase tracking-[0.2em] leading-relaxed">
            <div className="inline-flex items-center gap-3">
              <MapPin size={12} className="text-emerald-400 shrink-0" />
              <span>{address}</span>
            </div>
            <div className="pl-6 italic text-white/35">Walk-ins Welcome · Appointments Preferred</div>
            <div className="pl-6 text-white/35">{hours}</div>
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="pl-6 pt-1 inline-flex items-center gap-1.5 text-white/70 hover:text-white transition-colors cursor-pointer font-semibold"
            >
              <span>Get Directions</span>
              <ExternalLink size={11} />
            </a>
          </div>
        </div>
      </div>
      
      <div className="max-w-screen-2xl mx-auto mt-16 md:mt-32 pt-8 md:pt-10 border-t border-white/5 flex flex-col md:flex-row gap-2 md:gap-0 justify-between items-center text-center md:text-left text-[9px] tracking-widest uppercase text-white/20">
        <p>© 2026 {studioName}. All rights reserved.</p>
        <p>{address}</p>
      </div>
    </footer>
  );
}
