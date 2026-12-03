"use client";

import { useEffect, useState } from "react";
import { motion, useMotionValue, useSpring, AnimatePresence } from "framer-motion";

export default function CustomCursor() {
  const [isHovering, setIsHovering] = useState(false);
  const [cursorText, setCursorText] = useState("");

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  // High-response spring for outer follower ring (crisp, zero drag)
  const springConfig = { damping: 28, stiffness: 450, mass: 0.2 };
  const cursorX = useSpring(mouseX, springConfig);
  const cursorY = useSpring(mouseY, springConfig);

  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const checkDesktop = () => {
      const isFinePointer = window.matchMedia("(pointer: fine)").matches;
      const isWideEnough = window.innerWidth >= 768;
      const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setIsDesktop(isFinePointer && isWideEnough && !prefersReducedMotion);
    };

    checkDesktop();
    window.addEventListener("resize", checkDesktop);
    return () => window.removeEventListener("resize", checkDesktop);
  }, []);

  // Industry standard: inject cursor:none stylesheet only when custom cursor is active
  useEffect(() => {
    if (!isDesktop) return;

    const styleId = "__custom-cursor-hide";
    const existing = document.getElementById(styleId);
    if (existing) return;

    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = "*, *::before, *::after { cursor: none !important; }";
    document.head.appendChild(style);

    return () => {
      const el = document.getElementById(styleId);
      if (el) el.remove();
    };
  }, [isDesktop]);

  useEffect(() => {
    if (!isDesktop) return;

    const handleMouseMove = (e: MouseEvent) => {
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);

      const target = e.target instanceof Element ? e.target : null;
      if (target) {
        const cursorEl = target.closest<HTMLElement>("[data-cursor]");
        const hoverData = cursorEl?.dataset?.cursor;
        if (hoverData) {
          setIsHovering(true);
          setCursorText(hoverData);
        } else {
          setIsHovering(false);
          setCursorText("");
        }
      }
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, [mouseX, mouseY, isDesktop]);

  if (!isDesktop) return null;

  return (
    <>
      {/* ⚪ Outer Follower Ring (Silky Smooth Deco, No Layer Overdraw) */}
      <motion.div
        style={{
          left: cursorX,
          top: cursorY,
          translateX: "-50%",
          translateY: "-50%",
        }}
        className="fixed pointer-events-none z-[9999] hidden md:flex items-center justify-center rounded-full will-change-transform"
        animate={{
          width: isHovering ? 88 : 28,
          height: isHovering ? 88 : 28,
          backgroundColor: isHovering ? "rgba(255, 255, 255, 0.95)" : "rgba(255, 255, 255, 0.04)",
          borderColor: isHovering ? "rgba(255, 255, 255, 1)" : "rgba(255, 255, 255, 0.35)",
          borderWidth: 1,
        }}
        transition={{ type: "spring", damping: 26, stiffness: 350 }}
      >
        <AnimatePresence>
          {isHovering && cursorText && (
            <motion.span 
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="text-[9px] tracking-[0.2em] font-sans font-bold text-black uppercase whitespace-nowrap px-2 select-none"
            >
              {cursorText}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.div>

      {/* ⚪ Inner Precision Point (1:1 Direct Tracking — 0ms Latency) */}
      <motion.div
        style={{
          left: mouseX,
          top: mouseY,
          translateX: "-50%",
          translateY: "-50%",
        }}
        className="fixed pointer-events-none z-[10000] hidden md:block w-1.5 h-1.5 bg-white rounded-full shadow-[0_0_8px_rgba(255,255,255,0.8)] will-change-transform"
        animate={{
          opacity: isHovering ? 0 : 1,
          scale: isHovering ? 0.5 : 1,
        }}
        transition={{ duration: 0.15 }}
      />
    </>
  );
}
