"use client";
import {
  motion,
  useScroll,
  useTransform,
  AnimatePresence,
  useMotionValueEvent,
} from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { getSiteSettings, type SiteSettings } from "@/lib/supabase/queries";

const navLinks = [
  { name: "Gallery", href: "/gallery" },
  { name: "Artists", href: "/artists" },
  { name: "Healing Projects", href: "/healing-projects" },
  { name: "The Studio", href: "/studio" },
  { name: "Aftercare", href: "/aftercare" },
  { name: "Book a Session", href: "/inquire" },
] as const;

export default function Navbar() {
  const pathname = usePathname();
  const { scrollY } = useScroll();
  const [isHidden, setIsHidden] = useState(false);
  const [showLogo, setShowLogo] = useState(true);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [settings, setSettings] = useState<SiteSettings | null>(null);

  useEffect(() => {
    getSiteSettings().then((data) => {
      if (data) setSettings(data);
    }).catch(() => {});
  }, []);

  // Logo scale on scroll
  const logoScale = useTransform(scrollY, [0, 200], [1, 0.4]);

  useMotionValueEvent(scrollY, "change", (latest) => {
    setShowLogo(latest < 100);

    const previous = scrollY.getPrevious() ?? 0;

    if (latest > previous && latest > 150 && !isMenuOpen) {
      setIsHidden(true);
    } else {
      setIsHidden(false);
    }
  });

  // Lock body scroll when menu is open
  const handleMenuToggle = () => {
    const next = !isMenuOpen;
    setIsMenuOpen(next);
    if (next) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
  };

  const handleLinkClick = () => {
    setIsMenuOpen(false);
    document.body.style.overflow = "";
  };

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 pt-8 pointer-events-none">
      <div className="max-w-screen-2xl mx-auto px-6 lg:px-12 flex justify-between items-center">
        {/* Left Logo — visible near top */}
        <Link
          href="/"
          className={`pointer-events-auto relative z-[60] flex flex-col items-start origin-left group transition-opacity duration-500 ${
            showLogo && !isMenuOpen
              ? "opacity-100"
              : "opacity-0 pointer-events-none"
          }`}
        >
          <motion.div
            style={{ scale: logoScale }}
            className="w-12 h-12 md:w-16 md:h-16 lg:w-20 lg:h-20 relative flex items-center justify-center origin-left"
          >
            <Image
              src="/images/branding/logo.svg"
              alt="Art Heals"
              fill
              priority
              className="object-contain"
            />
          </motion.div>
          <motion.div
            style={{ scale: logoScale }}
            className="flex flex-col items-start mt-2 origin-left opacity-90 group-hover:opacity-100 transition-opacity"
          >
            <span className="font-serif text-white text-xs md:text-sm tracking-[0.2em] uppercase font-light">
              Art Heals.
            </span>
            <span className="font-sans text-white/50 text-[7px] md:text-[9px] tracking-[0.4em] uppercase font-medium mt-0.5">
              Est. Feb 2026
            </span>
          </motion.div>
        </Link>

        {/* Menu Toggle Button */}
        <motion.button
          variants={{
            visible: { y: 0, opacity: 1 },
            hidden: { y: "-150%", opacity: 0 },
          }}
          animate={isHidden ? "hidden" : "visible"}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          onClick={handleMenuToggle}
          aria-label="Toggle navigation menu"
          aria-expanded={isMenuOpen}
          className="pointer-events-auto relative z-[60] w-12 h-12 md:w-16 md:h-16 rounded-full border border-white/40 flex flex-col items-center justify-center gap-1.5 hover:bg-white hover:text-black transition-all duration-300 text-white group hover:border-white hover:scale-105"
        >
          {isMenuOpen ? (
            <X
              size={20}
              className="group-hover:text-black transition-colors"
            />
          ) : (
            <>
              <div className="w-5 h-[1px] bg-white group-hover:bg-black transition-colors" />
              <div className="w-3.5 h-[1px] bg-white group-hover:bg-black transition-colors ml-auto mr-[13px] md:mr-[17px]" />
            </>
          )}
        </motion.button>
      </div>

      {/* ——— Fullscreen Navigation Overlay ——— */}
      <AnimatePresence>
        {isMenuOpen && (
          <motion.div
            initial={{ clipPath: "circle(0% at calc(100% - 60px) 56px)" }}
            animate={{ clipPath: "circle(150% at calc(100% - 60px) 56px)" }}
            exit={{ clipPath: "circle(0% at calc(100% - 60px) 56px)" }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 z-[55] bg-[#0a0a0a] pointer-events-auto"
          >
            {/* Subtle grain texture overlay */}
            <div className="absolute inset-0 opacity-[0.03] bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIzMDAiIGhlaWdodD0iMzAwIj48ZmlsdGVyIGlkPSJhIiB4PSIwIiB5PSIwIj48ZmVUdXJidWxlbmNlIGJhc2VGcmVxdWVuY3k9Ii43NSIgc3RpdGNoVGlsZXM9InN0aXRjaCIgdHlwZT0iZnJhY3RhbE5vaXNlIi8+PGZlQ29sb3JNYXRyaXggdHlwZT0ic2F0dXJhdGUiIHZhbHVlcz0iMCIvPjwvZmlsdGVyPjxyZWN0IHdpZHRoPSIzMDAiIGhlaWdodD0iMzAwIiBmaWx0ZXI9InVybCgjYSkiIG9wYWNpdHk9IjAuMDUiLz48L3N2Zz4=')] pointer-events-none" />

            <div className="h-full flex flex-col lg:flex-row">
              {/* Primary Navigation Links */}
              <div className="flex-1 flex flex-col justify-center px-6 sm:px-12 md:px-20 lg:px-24 pt-24 pb-8 lg:py-0">
                <span className="font-sans text-[9px] sm:text-[10px] tracking-[0.4em] uppercase text-white/30 mb-6 sm:mb-8 block">
                  Navigation
                </span>
                <ul className="space-y-0 max-w-xl" role="navigation">
                  {navLinks.map((link, i) => {
                    const isActive = pathname === link.href;
                    const padded = String(i + 1).padStart(2, "0");
                    return (
                      <motion.li
                        key={link.name}
                        initial={{ opacity: 0, x: -16 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          delay: 0.12 + i * 0.04,
                          duration: 0.35,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        onMouseEnter={() => setHoveredIndex(i)}
                        onMouseLeave={() => setHoveredIndex(null)}
                        className="group border-b border-white/[0.06] first:border-t"
                      >
                        <Link
                          href={link.href}
                          onClick={handleLinkClick}
                          className={`flex items-center gap-4 sm:gap-6 py-3.5 sm:py-4 md:py-5 transition-all duration-300 ${
                            isActive
                              ? "text-white"
                              : hoveredIndex === null
                              ? "text-white/60"
                              : hoveredIndex === i
                              ? "text-white"
                              : "text-white/20"
                          }`}
                        >
                          {/* Link Number */}
                          <span
                            className={`font-sans text-[10px] sm:text-[11px] tracking-[0.2em] tabular-nums transition-all duration-300 min-w-[24px] ${
                              isActive
                                ? "text-white/80"
                                : hoveredIndex === i
                                ? "text-white/60"
                                : "text-white/20"
                            }`}
                          >
                            {padded}
                          </span>

                          {/* Active Indicator Dot */}
                          <span
                            className={`w-1.5 h-1.5 rounded-full transition-all duration-300 flex-shrink-0 ${
                              isActive
                                ? "bg-white scale-100"
                                : "bg-transparent scale-0"
                            }`}
                          />

                          {/* Link Text */}
                          <span className="font-sans font-light text-base sm:text-lg md:text-xl lg:text-[22px] tracking-[0.02em] leading-tight transition-all duration-300 group-hover:tracking-[0.06em]">
                            {link.name}
                          </span>

                          {/* Hover Arrow */}
                          <motion.span
                            initial={{ opacity: 0, x: -8 }}
                            animate={
                              hoveredIndex === i
                                ? { opacity: 1, x: 0 }
                                : { opacity: 0, x: -8 }
                            }
                            transition={{ duration: 0.25 }}
                            className="ml-auto font-sans text-sm text-white/40 hidden sm:block"
                          >
                            →
                          </motion.span>
                        </Link>
                      </motion.li>
                    );
                  })}
                </ul>
              </div>

              {/* Secondary Info — Right Side (desktop only) */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.6, duration: 0.6 }}
                className="hidden lg:flex flex-col justify-end px-16 xl:px-24 pb-16 w-[380px] xl:w-[420px] border-l border-white/[0.04]"
              >
                {/* Studio Info */}
                <div className="space-y-10">
                  <div>
                    <span className="text-white/25 font-sans text-[10px] tracking-[0.35em] uppercase block mb-4">
                      Studio
                    </span>
                    <p className="font-sans text-white/50 text-sm leading-relaxed">
                      {settings?.studioName || "Art Heals Tattoo Atelier"}
                      <br />
                      {settings?.address || "Thamel, Kathmandu, Nepal"}
                    </p>
                  </div>

                  <div>
                    <span className="text-white/25 font-sans text-[10px] tracking-[0.35em] uppercase block mb-4">
                      Contact
                    </span>
                    <div className="space-y-2">
                      <a
                        href={`mailto:${settings?.email || "Artheals.111@gmail.com"}`}
                        className="font-sans text-white/50 text-sm hover:text-white transition-colors duration-300 block"
                      >
                        {settings?.email || "Artheals.111@gmail.com"}
                      </a>
                    </div>
                  </div>

                  <div>
                    <span className="text-white/25 font-sans text-[10px] tracking-[0.35em] uppercase block mb-4">
                      Social
                    </span>
                    <div className="flex gap-6">
                      <a
                        href={settings?.instagram || "https://instagram.com/artheals_tattooandgallery"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-sans text-white/40 text-xs tracking-[0.15em] uppercase hover:text-white transition-colors duration-300"
                      >
                        Instagram
                      </a>
                      <a
                        href={settings?.facebook || "https://facebook.com"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-sans text-white/40 text-xs tracking-[0.15em] uppercase hover:text-white transition-colors duration-300"
                      >
                        Facebook
                      </a>
                    </div>
                  </div>
                </div>

                {/* Bottom branding */}
                <div className="mt-auto pt-16">
                  <span className="font-sans text-white/10 text-[10px] tracking-[0.3em] uppercase">
                    © {new Date().getFullYear()} Art Heals
                  </span>
                </div>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
}
