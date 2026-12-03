"use client";

import { motion, AnimatePresence } from "framer-motion";
import { X, Upload, Save, RefreshCw } from "lucide-react";
import { useState, useEffect } from "react";
import type { HealingProject } from "@/lib/supabase/queries";
import { imageUrl } from "@/lib/supabase/queries";
import Image from "next/image";

interface EditHealingProjectModalProps {
  isOpen: boolean;
  project: HealingProject | null;
  onClose: () => void;
  onSave: (id: string, fd: FormData) => Promise<void>;
}

export default function EditHealingProjectModal({
  isOpen,
  project,
  onClose,
  onSave,
}: EditHealingProjectModalProps) {
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [publishedAt, setPublishedAt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (project) {
      setTitle(project.title || "");
      setSubtitle(project.subtitle || "");
      setExcerpt(project.excerpt || "");
      setPublishedAt(project.publishedAt ? project.publishedAt.slice(0, 10) : new Date().toISOString().slice(0, 10));
      setFile(null);
      setPreviewUrl(project.coverImage ? imageUrl(project.coverImage, 600) : null);
    }
  }, [project]);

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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      setFile(selected);
      setPreviewUrl(URL.createObjectURL(selected));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !title || !subtitle || !excerpt) return;

    setIsSaving(true);
    try {
      const fd = new FormData();
      fd.append("action", "update");
      fd.append("id", project._id);
      fd.append("title", title);
      fd.append("subtitle", subtitle);
      fd.append("excerpt", excerpt);
      fd.append("publishedAt", publishedAt ? new Date(publishedAt).toISOString() : new Date().toISOString());
      if (file) {
        fd.append("coverImage", file);
      }

      await onSave(project._id, fd);
      onClose();
    } catch (error) {
      console.error("Failed to update healing project:", error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && project && (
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
                <h3 className="font-serif text-2xl tracking-wide">Edit Healing Project Story</h3>
                <p className="font-sans text-xs text-white/50 font-light">
                  Update narrative text, metadata, date, and cover photography.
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
                  Story Title <span className="text-red-400">*</span>
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. Sacred Geometry & Anatomical Alignment"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="bg-black/60 border border-white/10 rounded-xl px-4 py-3 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/50 font-semibold">
                    Subtitle / Read Time <span className="text-red-400">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. February 04 • 5 minutes • Craft"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    className="bg-black/60 border border-white/10 rounded-xl px-4 py-3 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/50 font-semibold">
                    Publish Date
                  </label>
                  <input
                    type="date"
                    value={publishedAt}
                    onChange={(e) => setPublishedAt(e.target.value)}
                    className="bg-black/60 border border-white/10 rounded-xl px-4 py-3 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-sans text-[10px] tracking-widest uppercase text-white/50 font-semibold">
                  Story Excerpt / Synopsis <span className="text-red-400">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="A concise summary of the piece, symbolism, or transformation..."
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  className="bg-black/60 border border-white/10 rounded-xl p-3 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white leading-relaxed font-light"
                />
              </div>

              {/* Cover Image Upload & Preview */}
              <div className="flex flex-col gap-2">
                <label className="font-sans text-[10px] tracking-widest uppercase text-white/50 font-semibold">
                  Cover Photo (Optional Replacement)
                </label>
                <div className="flex items-center gap-4">
                  {previewUrl && (
                    <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-white/20 shrink-0 bg-black">
                      <Image
                        src={previewUrl}
                        alt="Preview"
                        fill
                        className="object-cover"
                      />
                    </div>
                  )}
                  <label className="flex-1 flex flex-col items-center justify-center border border-dashed border-white/20 hover:border-white/40 rounded-xl p-4 cursor-pointer transition-colors bg-black/40">
                    <Upload size={18} className="text-white/40 mb-1" />
                    <span className="font-sans text-xs text-white/60 font-medium">
                      {file ? file.name : "Select new image file"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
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
                  disabled={isSaving || !title || !subtitle || !excerpt}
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
