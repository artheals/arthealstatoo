"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { ShieldCheck, Thermometer, Sparkles } from "lucide-react";
import type { Aftercare } from "@/lib/supabase/queries";

const ICONS = [
  <Thermometer key="1" className="text-red-400/60" />,
  <ShieldCheck key="2" className="text-sky-400/60" />,
  <Sparkles key="3" className="text-amber-400/60" />,
];

interface AftercareClientProps {
  aftercareList: Aftercare[];
}

export default function AftercareClient({ aftercareList }: AftercareClientProps) {
  return (
    <div className="max-w-screen-xl mx-auto px-6 pt-28 md:pt-36 pb-16 md:pb-24 flex flex-col gap-12 md:gap-24">
      {/* Header */}
      <section className="text-center max-w-3xl mx-auto flex flex-col gap-8">
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="font-sans text-[10px] tracking-[0.4em] uppercase text-white/40"
        >
          Aftercare Instructions
        </motion.span>
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-5xl md:text-7xl font-serif"
        >
          Healing <span className="italic">Guide.</span>
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="text-white/60 font-sans text-lg font-light leading-relaxed"
        >
          Taking care of your new tattoo is just as important as getting it. Follow these steps so it heals perfectly.
        </motion.p>
      </section>

      {/* Phases Grid */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {aftercareList.map((item, i) => (
          <motion.div
            key={item._id}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1, duration: 0.8 }}
            viewport={{ once: true }}
            className="bg-white/5 border border-white/10 p-8 flex flex-col justify-between gap-8 rounded-sm hover:border-white/20 transition-colors"
          >
            <div className="flex flex-col gap-6">
              <div className="flex justify-between items-start">
                <div className="p-3 bg-white/5 rounded-sm">
                  {ICONS[i % ICONS.length]}
                </div>
                <span className="font-sans text-[10px] tracking-widest uppercase text-white/40 bg-white/5 px-3 py-1 rounded-full">
                  {item.stage}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <h3 className="font-serif text-2xl">{item.title}</h3>
                {item.warningNote && (
                  <p className="text-white/50 font-sans text-xs leading-relaxed italic">
                    {item.warningNote}
                  </p>
                )}
              </div>

              {item.instructions && item.instructions.length > 0 && (
                <ul className="flex flex-col gap-3 font-sans text-xs text-white/70 leading-relaxed border-t border-white/10 pt-6">
                  {item.instructions.map((step, idx) => (
                    <li key={idx} className="flex gap-3">
                      <span className="text-white/30">&bull;</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </motion.div>
        ))}
      </section>

      {/* Touch-Up & Support CTA */}
      <section className="bg-white/5 border border-white/10 p-12 text-center flex flex-col items-center gap-6 max-w-3xl mx-auto rounded-sm">
        <h3 className="font-serif text-3xl">Need a Touch-Up or Have Questions?</h3>
        <p className="text-white/60 font-sans text-sm max-w-xl font-light leading-relaxed">
          Everyone heals a bit differently. If anything looks off or you want to schedule your free touch-up, just reach out — we&apos;ve got you covered.
        </p>
        <Link
          href="/inquire"
          className="mt-2 inline-flex items-center gap-4 bg-white text-black px-8 py-4 font-sans text-[10px] tracking-[0.3em] uppercase font-bold hover:bg-zinc-200 transition-colors"
        >
          Contact Studio
        </Link>
      </section>
    </div>
  );
}
