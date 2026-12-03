"use client";

import { motion, AnimatePresence } from "framer-motion";
import { X, Save, RefreshCw } from "lucide-react";
import { useState, useEffect } from "react";
import type { Aftercare } from "@/lib/supabase/queries";

interface EditAftercareModalProps {
  isOpen: boolean;
  item: Aftercare | null;
  onClose: () => void;
  onSave: (id: string, data: { title: string; stage: string; instructions: string[]; warningNote: string }) => Promise<void>;
}

export default function EditAftercareModal({
  isOpen,
  item,
  onClose,
  onSave,
}: EditAftercareModalProps) {
  const [title, setTitle] = useState("");
  const [stage, setStage] = useState("");
  const [instructionsText, setInstructionsText] = useState("");
  const [warningNote, setWarningNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (item) {
      setTitle(item.title || "");
      setStage(item.stage || "");
      setInstructionsText(item.instructions ? item.instructions.join("\n") : "");
      setWarningNote(item.warningNote || "");
    }
  }, [item]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item || !title || !stage) return;

    setIsSaving(true);
    try {
      const instructions = instructionsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      await onSave(item._id, {
        title,
        stage,
        instructions,
        warningNote,
      });
      onClose();
    } catch (error) {
      console.error("Failed to update aftercare:", error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && item && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-md"
          />

          {/* Modal Container */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="relative w-full max-w-xl bg-zinc-950/90 border border-white/15 p-6 md:p-8 rounded-2xl shadow-2xl z-10 flex flex-col gap-6 text-white max-h-[90vh] overflow-y-auto"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex flex-col gap-0.5">
                <h3 className="font-serif text-2xl tracking-wide">Edit Aftercare Phase</h3>
                <p className="font-sans text-xs text-white/50 font-light">
                  Update protocol instructions and medical cautions for this stage.
                </p>
              </div>
              <button
                onClick={onClose}
                className="text-white/40 hover:text-white transition-colors p-2 cursor-pointer rounded-lg hover:bg-white/5"
              >
                <X size={20} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <label className="font-sans text-[10px] tracking-widest uppercase text-white/50 font-semibold">
                  Section Title <span className="text-red-400">*</span>
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. Phase 1: Initial Settlement"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="bg-black/60 border border-white/10 rounded-xl px-4 py-3 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-sans text-[10px] tracking-widest uppercase text-white/50 font-semibold">
                  Healing Stage Timeline <span className="text-red-400">*</span>
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. Day 1-3 (Protection & Cleansing)"
                  value={stage}
                  onChange={(e) => setStage(e.target.value)}
                  className="bg-black/60 border border-white/10 rounded-xl px-4 py-3 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-sans text-[10px] tracking-widest uppercase text-white/50 font-semibold">
                  Step-by-Step Instructions (One per line)
                </label>
                <textarea
                  rows={5}
                  placeholder="Wash with lukewarm water and unscented soap.&#10;Pat dry with clean paper towel. Do not rub.&#10;Apply a very thin layer of ointment."
                  value={instructionsText}
                  onChange={(e) => setInstructionsText(e.target.value)}
                  className="bg-black/60 border border-white/10 rounded-xl p-4 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white leading-relaxed font-light"
                />
                <span className="text-[10px] text-white/30 font-sans">
                  Each line in this box will become a numbered bullet point for the client.
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-sans text-[10px] tracking-widest uppercase text-white/50 font-semibold">
                  Important Caution / Warning Note
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Your piece is in its most delicate state. Avoid direct sunlight and submerged water."
                  value={warningNote}
                  onChange={(e) => setWarningNote(e.target.value)}
                  className="bg-black/60 border border-white/10 rounded-xl p-3 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white font-light"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-3 rounded-xl font-sans text-xs tracking-widest uppercase text-white/60 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || !title || !stage}
                  className="bg-white text-black px-7 py-3 rounded-xl font-sans text-xs tracking-widest uppercase font-bold hover:bg-zinc-200 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-lg"
                >
                  {isSaving ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save size={14} />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
