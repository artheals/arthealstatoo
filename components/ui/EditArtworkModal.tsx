"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Upload,
  RefreshCw,
  Star,
  Plus,
  Check,
  Image as ImageIcon,
  Sparkles,
} from "lucide-react";
import CustomSelect from "@/components/ui/CustomSelect";
import {
  imageUrl,
  type Artwork,
  type Artist,
} from "@/lib/supabase/queries";
import {
  optimizeImageForUpload,
  formatFileBytes,
  validateClientImageFile,
  MAX_SERVER_IMAGE_BYTES,
} from "@/lib/image-optimize";
import { DEFAULT_SELECTED_WORKS_LIMIT } from "@/lib/selected-works";

interface EditArtworkModalProps {
  isOpen: boolean;
  artwork: Artwork | null; // null = Upload New Artwork, non-null = Edit Existing Artwork
  categories: string[];
  artists: Artist[];
  featuredCount: number;
  featuredLimit?: number;
  onClose: () => void;
  onCreateCategory: (name: string) => Promise<void>;
  onSaved: (message: string) => Promise<void>;
}

export default function EditArtworkModal({
  isOpen,
  artwork,
  categories,
  artists,
  featuredCount,
  featuredLimit = DEFAULT_SELECTED_WORKS_LIMIT,
  onClose,
  onCreateCategory,
  onSaved,
}: EditArtworkModalProps) {
  const isEditing = artwork !== null;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState("");
  const [style, setStyle] = useState("");
  const [artistId, setArtistId] = useState("");
  const [featured, setFeatured] = useState(false);
  const [description, setDescription] = useState("");

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressionNote, setCompressionNote] = useState<string>("");
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [isCreatingTag, setIsCreatingTag] = useState(false);
  const [inlineTag, setInlineTag] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setError("");
    setCompressionNote("");
    setSelectedFile(null);
    setIsCreatingTag(false);
    setInlineTag("");
    setIsDragging(false);

    if (artwork) {
      setTitle(artwork.title || "");
      setStyle(artwork.categoryRef?.title || artwork.style || "");
      setArtistId(artwork.artist_id || "");
      setFeatured(Boolean(artwork.featured));
      setDescription(artwork.description || "");
      setPreviewUrl(imageUrl(artwork.image_url || artwork.image, 800));
    } else {
      setTitle("");
      setStyle("");
      setArtistId("");
      setFeatured(featuredCount < featuredLimit);
      setDescription("");
      setPreviewUrl(null);
    }
  }, [isOpen, artwork, featuredCount, featuredLimit]);

  // Revoke object URLs created for local file previews
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Escape key & body scroll lock
  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = "hidden";
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSaving) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKey);
    };
  }, [isOpen, isSaving, onClose]);

  const handleFilePicked = async (rawFile: File | null) => {
    if (!rawFile) return;
    setError("");

    const check = validateClientImageFile(rawFile);
    if (!check.ok) {
      setError(check.error);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setIsOptimizing(true);
    try {
      const optimized = await optimizeImageForUpload(rawFile, {
        maxDimension: 1400,
        quality: 0.86,
      });

      if (optimized.file.size > MAX_SERVER_IMAGE_BYTES) {
        setError("Optimized image still exceeds the 10 MB limit. Please choose a smaller photo.");
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }

      setSelectedFile(optimized.file);
      const nextBlob = URL.createObjectURL(optimized.file);
      setPreviewUrl((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return nextBlob;
      });
      if (optimized.wasOptimized) {
        setCompressionNote(
          `Optimized ${formatFileBytes(optimized.originalBytes)} → ${formatFileBytes(optimized.optimizedBytes)} WebP`
        );
      } else {
        setCompressionNote(`${formatFileBytes(optimized.optimizedBytes)}`);
      }
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleCreateInlineTag = async () => {
    const trimmed = inlineTag.trim();
    if (!trimmed) return;
    await onCreateCategory(trimmed);
    setStyle(trimmed);
    setInlineTag("");
    setIsCreatingTag(false);
  };

  const otherFeaturedCount =
    isEditing && artwork?.featured ? Math.max(0, featuredCount - 1) : featuredCount;
  const isFeaturedCapReached = !featured && otherFeaturedCount >= featuredLimit;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditing && !selectedFile) {
      setError("Please attach a tattoo photograph before publishing.");
      return;
    }
    if (!title.trim()) {
      setError("Please enter an artwork title.");
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      const fd = new FormData();
      if (isEditing && artwork) {
        fd.append("action", "update");
        fd.append("id", artwork._id);
      }
      fd.append("title", title.trim());
      fd.append("style", style);
      fd.append("artistId", artistId);
      fd.append("featured", String(featured));
      fd.append("description", description.trim());
      if (selectedFile) {
        fd.append("image", selectedFile);
      }

      const res = await fetch("/api/admin/artwork", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.success) {
        setError(data?.error || "Failed to save artwork.");
        return;
      }

      await onSaved(
        isEditing
          ? "Artwork updated in Portfolio Gallery!"
          : "Tattoo Artwork uploaded to Supabase!"
      );
      onClose();
    } catch {
      setError("Network error while saving artwork.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !isSaving && onClose()}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="artwork-modal-title"
            data-testid="artwork-modal"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-zinc-950 border border-white/15 rounded-3xl p-6 md:p-8 shadow-2xl my-8 max-h-[90vh] overflow-y-auto"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 pb-6 border-b border-white/10">
              <div className="flex flex-col gap-1">
                <span className="font-sans text-[10px] uppercase tracking-[0.3em] text-[#C5A059] font-semibold">
                  {isEditing ? "Edit Portfolio Piece" : "Publish to Portfolio"}
                </span>
                <h2 id="artwork-modal-title" className="font-serif text-2xl md:text-3xl text-white">
                  {isEditing ? "Edit Tattoo Artwork" : "Upload New Tattoo Artwork"}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={onClose}
                disabled={isSaving}
                className="p-2.5 rounded-xl text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-6 pt-6">
              {/* Drag & Drop Photo Zone */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/50">
                    Tattoo Photograph {isEditing ? "(Optional replacement)" : "*"}
                  </label>
                  {compressionNote && (
                    <span className="font-mono text-[10px] text-emerald-400 flex items-center gap-1">
                      <Sparkles size={11} />
                      {compressionNote}
                    </span>
                  )}
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const f = e.dataTransfer.files?.[0] || null;
                    if (f) void handleFilePicked(f);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`relative rounded-2xl border-2 border-dashed transition-colors cursor-pointer overflow-hidden ${
                    isDragging
                      ? "border-[#C5A059] bg-[#C5A059]/10"
                      : "border-white/15 hover:border-white/35 bg-black/50"
                  }`}
                >
                  {previewUrl ? (
                    <div className="flex flex-col sm:flex-row items-center gap-5 p-4">
                      <div className="relative w-32 aspect-[3/4] rounded-xl overflow-hidden bg-zinc-900 border border-white/10 shrink-0">
                        <Image
                          src={previewUrl}
                          alt={title || "Artwork preview"}
                          fill
                          className="object-cover"
                        />
                      </div>
                      <div className="flex flex-col gap-2 text-center sm:text-left">
                        <span className="font-sans text-xs text-white font-medium">
                          {selectedFile ? selectedFile.name : "Current published photograph"}
                        </span>
                        <span className="font-sans text-[11px] text-white/40">
                          Click or drop another image to replace. Automatically optimized to crisp WebP for fast mobile loads.
                        </span>
                        <span className="inline-flex items-center justify-center sm:justify-start gap-1.5 text-[10px] uppercase tracking-widest text-[#C5A059] font-semibold pt-1">
                          <Upload size={12} />
                          {isOptimizing ? "Optimizing image..." : "Choose Different Photo"}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-10 px-6 text-center gap-2">
                      <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-white/50">
                        {isOptimizing ? (
                          <RefreshCw size={20} className="animate-spin text-[#C5A059]" />
                        ) : (
                          <ImageIcon size={20} />
                        )}
                      </div>
                      <span className="font-sans text-xs text-white/80 font-medium">
                        {isOptimizing ? "Optimizing to WebP..." : "Click to upload or drag & drop photo"}
                      </span>
                      <span className="font-sans text-[10px] uppercase tracking-widest text-white/35">
                        JPG, PNG, WebP (auto-compressed for fast loading)
                      </span>
                    </div>
                  )}

                  <input
                    ref={fileInputRef}
                    data-testid="artwork-file-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => void handleFilePicked(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Title + Style Category */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="flex flex-col gap-2">
                  <label htmlFor="artwork-title-input" className="font-sans text-[10px] tracking-widest uppercase text-white/50">
                    Artwork Title *
                  </label>
                  <input
                    id="artwork-title-input"
                    required
                    type="text"
                    placeholder="e.g. Dragon Realism Sleeve"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="bg-black/60 border border-white/15 rounded-xl px-4 py-3.5 font-sans text-sm text-white outline-none focus:border-white/50 transition-colors"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/50">
                      Style Category
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsCreatingTag((v) => !v)}
                      className="text-[10px] font-sans tracking-widest uppercase text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
                    >
                      {isCreatingTag ? <X size={11} /> : <Plus size={11} />}
                      <span>{isCreatingTag ? "Pick Existing" : "New Style"}</span>
                    </button>
                  </div>

                  {isCreatingTag ? (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        autoFocus
                        placeholder="e.g. Japanese Irezumi"
                        value={inlineTag}
                        onChange={(e) => setInlineTag(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleCreateInlineTag();
                          }
                        }}
                        className="flex-1 bg-black/80 border border-emerald-500/40 rounded-xl px-3.5 py-3 font-sans text-sm text-white outline-none focus:border-emerald-400"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCreateInlineTag()}
                        disabled={!inlineTag.trim()}
                        className="bg-emerald-400 text-black px-3.5 rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-emerald-300 cursor-pointer disabled:opacity-40"
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <CustomSelect
                      value={style}
                      onChange={(val) => {
                        if (val === "__create_new__") {
                          setIsCreatingTag(true);
                        } else {
                          setStyle(val);
                        }
                      }}
                      placeholder="Select Style Tag..."
                      options={[
                        ...categories.map((c) => ({ value: c, label: c })),
                        { value: "__create_new__", label: "+ Create New Style..." },
                      ]}
                    />
                  )}
                </div>
              </div>

              {/* Resident Artist Attribution */}
              <div className="flex flex-col gap-2">
                <label className="font-sans text-[10px] tracking-widest uppercase text-white/50">
                  Artist Credit (Shown in Gallery & Artist Filter)
                </label>
                <CustomSelect
                  value={artistId}
                  onChange={setArtistId}
                  placeholder="Art Heals Studio (Unassigned)"
                  options={[
                    { value: "", label: "Art Heals Studio (Unassigned)" },
                    ...artists.map((a) => ({
                      value: a._id,
                      label: `${a.name} — ${a.specialty}`,
                    })),
                  ]}
                />
              </div>

              {/* Short Description */}
              <div className="flex flex-col gap-2">
                <label htmlFor="artwork-desc-input" className="font-sans text-[10px] tracking-widest uppercase text-white/50">
                  Optional Caption / Technique Notes
                </label>
                <textarea
                  id="artwork-desc-input"
                  rows={2}
                  placeholder="e.g. Single-needle black & grey realism completed in two sessions..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="bg-black/60 border border-white/15 rounded-xl p-3.5 font-sans text-sm text-white outline-none focus:border-white/50 transition-colors"
                />
              </div>

              {/* Featured on Homepage Toggle */}
              <label
                htmlFor="artwork-featured-toggle"
                className={`flex items-center justify-between gap-4 p-4 rounded-2xl border transition-colors ${
                  featured
                    ? "bg-[#C5A059]/10 border-[#C5A059]/40 cursor-pointer"
                    : isFeaturedCapReached
                    ? "bg-white/[0.02] border-amber-500/25 opacity-75 cursor-not-allowed"
                    : "bg-white/[0.03] border-white/10 hover:border-white/25 cursor-pointer"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      featured
                        ? "bg-[#C5A059] text-black"
                        : "bg-white/10 text-white/40"
                    }`}
                  >
                    <Star size={16} className={featured ? "fill-black" : ""} />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-sans text-xs font-semibold text-white">
                      Feature on Homepage &ldquo;Selected Works&rdquo;
                    </span>
                    <span
                      className={`font-sans text-[11px] ${
                        isFeaturedCapReached ? "text-amber-300/80" : "text-white/45"
                      }`}
                    >
                      {isFeaturedCapReached
                        ? `All ${featuredLimit} Homepage slots are filled — increase the Homepage limit or unstar an existing piece first.`
                        : `Up to ${featuredLimit} starred pieces showcase on the front page (${featuredCount} / ${featuredLimit} starred).`}
                    </span>
                  </div>
                </div>
                <input
                  id="artwork-featured-toggle"
                  type="checkbox"
                  checked={featured}
                  disabled={isFeaturedCapReached}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="w-5 h-5 accent-[#C5A059] cursor-pointer disabled:cursor-not-allowed"
                />
              </label>

              {error && (
                <p className="text-xs text-rose-400 font-sans bg-rose-500/10 border border-rose-500/20 rounded-xl px-4 py-3">
                  {error}
                </p>
              )}

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSaving}
                  className="px-5 py-3 rounded-xl font-sans text-xs tracking-widest uppercase text-white/60 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || isOptimizing || !title.trim()}
                  data-testid="submit-artwork-btn"
                  className="bg-white text-black px-7 py-3 rounded-xl font-sans text-xs tracking-widest uppercase font-bold hover:bg-zinc-200 transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  {isSaving ? (
                    <RefreshCw size={15} className="animate-spin" />
                  ) : isEditing ? (
                    <Check size={15} />
                  ) : (
                    <Upload size={15} />
                  )}
                  <span>
                    {isSaving
                      ? "Saving..."
                      : isEditing
                      ? "Save Changes"
                      : "Upload Tattoo Photo"}
                  </span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
