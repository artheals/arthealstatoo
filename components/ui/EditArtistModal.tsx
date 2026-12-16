"use client";

import { motion, AnimatePresence } from "framer-motion";
import { X, Upload } from "lucide-react";
import { useState, useEffect } from "react";
import type { Artist } from "@/lib/supabase/queries";
import { imageUrl } from "@/lib/supabase/queries";
import {
  optimizeImageForUpload,
  validateClientImageFile,
  MAX_SERVER_IMAGE_BYTES,
  formatFileBytes,
} from "@/lib/image-optimize";
import Image from "next/image";

interface EditArtistModalProps {
  isOpen: boolean;
  artist: Artist | null;
  onClose: () => void;
  onSave: (id: string, fd: FormData) => Promise<void>;
}

export default function EditArtistModal({
  isOpen,
  artist,
  onClose,
  onSave,
}: EditArtistModalProps) {
  const [name, setName] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [bio, setBio] = useState("");
  const [instagram, setInstagram] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileNote, setFileNote] = useState("");
  const [fileError, setFileError] = useState("");
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Sync state with selected artist
  useEffect(() => {
    if (artist) {
      setName(artist.name || "");
      setSpecialty(artist.specialty || "");
      setBio(artist.bio || "");
      setInstagram(artist.instagram || "");
      setFile(null);
      setFileNote("");
      setFileError("");
      setPreviewUrl(artist.avatar ? imageUrl(artist.avatar, 400) : null);
    }
  }, [artist]);

  // Lock scroll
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

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFileError("");

    const check = validateClientImageFile(selected);
    if (!check.ok) {
      setFileError(check.error);
      e.target.value = "";
      return;
    }

    setIsOptimizing(true);
    try {
      const optimized = await optimizeImageForUpload(selected, {
        maxDimension: 1200,
        quality: 0.86,
      });
      if (optimized.file.size > MAX_SERVER_IMAGE_BYTES) {
        setFileError("Optimized portrait exceeds 10 MB. Please choose a smaller photo.");
        e.target.value = "";
        return;
      }
      setFile(optimized.file);
      setPreviewUrl(URL.createObjectURL(optimized.file));
      setFileNote(
        optimized.wasOptimized
          ? `${formatFileBytes(optimized.originalBytes)} → ${formatFileBytes(optimized.optimizedBytes)} WebP`
          : formatFileBytes(optimized.optimizedBytes)
      );
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!artist || !name || !specialty) return;
    
    setIsSaving(true);
    const fd = new FormData();
    fd.append("action", "update");
    fd.append("id", artist._id);
    fd.append("name", name);
    fd.append("specialty", specialty);
    fd.append("bio", bio);
    fd.append("instagram", instagram);
    if (file) {
      fd.append("avatar", file);
    }

    try {
      await onSave(artist._id, fd);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && artist && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-sm"
          />

          <div className="fixed inset-0 z-[1001] flex items-center justify-center p-4 sm:p-6 pointer-events-none">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: "spring", damping: 25, stiffness: 300, duration: 0.25 }}
              className="relative w-full max-w-2xl bg-[#111111] border border-white/10 rounded-2xl shadow-2xl overflow-hidden pointer-events-auto flex flex-col max-h-[90vh]"
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 shrink-0">
                <h2 className="text-lg font-serif tracking-wide text-white">Edit Resident Artist</h2>
                <button
                  onClick={onClose}
                  className="p-2 -mr-2 text-white/50 hover:text-white transition-colors rounded-full hover:bg-white/5"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-white/10">
                <form id="edit-artist-form" onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
                  <div className="flex flex-col md:flex-row gap-5">
                    {/* Avatar Upload */}
                    <div className="flex-shrink-0">
                      <label className="block text-[11px] uppercase tracking-widest text-white/40 font-bold mb-2">Avatar</label>
                      <div className="relative w-32 h-32 rounded-xl border-2 border-dashed border-white/20 bg-black overflow-hidden group cursor-pointer">
                        {previewUrl ? (
                          <Image src={previewUrl} alt="Avatar Preview" fill className="object-cover group-hover:opacity-50 transition-opacity" />
                        ) : (
                          <div className="absolute inset-0 flex flex-col items-center justify-center text-white/30">
                            <Upload size={24} className="mb-2" />
                          </div>
                        )}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          className="absolute inset-0 opacity-0 cursor-pointer"
                          onChange={(e) => void handleAvatarChange(e)}
                        />
                      </div>
                      {isOptimizing && (
                        <p className="mt-1.5 text-[10px] font-mono text-amber-300">Optimizing...</p>
                      )}
                      {fileNote && !isOptimizing && (
                        <p className="mt-1.5 text-[10px] font-mono text-emerald-400">{fileNote}</p>
                      )}
                      {fileError && (
                        <p className="mt-1.5 text-[10px] font-sans text-rose-400 max-w-[140px]">{fileError}</p>
                      )}
                    </div>

                    <div className="flex-1 flex flex-col gap-4">
                      <div>
                        <label className="block text-[11px] uppercase tracking-widest text-white/40 font-bold mb-2">Full Name</label>
                        <input
                          type="text"
                          data-testid="edit-artist-name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:border-white/30 outline-none transition-colors"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] uppercase tracking-widest text-white/40 font-bold mb-2">Specialty / Title</label>
                        <input
                          type="text"
                          data-testid="edit-artist-specialty"
                          value={specialty}
                          onChange={(e) => setSpecialty(e.target.value)}
                          className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:border-white/30 outline-none transition-colors"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-widest text-white/40 font-bold mb-2">Biography</label>
                    <textarea
                      data-testid="edit-artist-bio"
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      rows={4}
                      className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:border-white/30 outline-none transition-colors resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-widest text-white/40 font-bold mb-2">Instagram Link / Handle</label>
                    <input
                      type="text"
                      data-testid="edit-artist-instagram"
                      value={instagram}
                      onChange={(e) => setInstagram(e.target.value)}
                      className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:border-white/30 outline-none transition-colors"
                      placeholder="@username or https://instagram.com/username"
                    />
                  </div>
                </form>
              </div>

              <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-white/5 bg-black/20 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSaving}
                  className="px-5 py-2.5 text-sm text-white/70 hover:text-white transition-colors min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="edit-artist-form"
                  disabled={isSaving || isOptimizing}
                  className="px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm rounded-full transition-all active:scale-[0.98] disabled:opacity-50 min-h-[44px] cursor-pointer"
                >
                  {isSaving ? "Saving..." : isOptimizing ? "Optimizing..." : "Save Changes"}
                </button>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
