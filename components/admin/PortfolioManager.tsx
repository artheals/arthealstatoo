"use client";

import { useState, useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Tag,
  Plus,
  X,
  Star,
  Edit2,
  Trash2,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Check,
  Search,
  Image as ImageIcon,
  User,
} from "lucide-react";
import {
  imageUrl,
  type Artwork,
  type Artist,
} from "@/lib/supabase/queries";
import EditArtworkModal from "@/components/ui/EditArtworkModal";
import CustomSelect from "@/components/ui/CustomSelect";
import AdminPaginationBar from "@/components/admin/AdminPaginationBar";
import { SELECTED_WORKS_LIMIT_OPTIONS } from "@/lib/selected-works";

const PORTFOLIO_PAGE_SIZE_OPTIONS = [12, 24, 48] as const;

interface PortfolioManagerProps {
  artworks: Artwork[];
  categories: string[];
  artists: Artist[];
  featuredLimit: number;
  isSavingCategories: boolean;
  onSaveCategories: (list: string[]) => Promise<void>;
  onRenameCategory: (oldTitle: string, newTitle: string) => Promise<void>;
  onDeleteArtwork: (id: string) => void;
  onToggleFeatured: (artwork: Artwork) => Promise<void>;
  onChangeFeaturedLimit: (nextLimit: number) => Promise<void>;
  onRefresh: (toastMessage: string) => Promise<void>;
  onRequestRemoveCategory: (index: number, usageCount: number) => void;
}

export default function PortfolioManager({
  artworks,
  categories,
  artists,
  featuredLimit,
  isSavingCategories,
  onSaveCategories,
  onRenameCategory,
  onDeleteArtwork,
  onToggleFeatured,
  onChangeFeaturedLimit,
  onRefresh,
  onRequestRemoveCategory,
}: PortfolioManagerProps) {
  const [isSavingLimit, setIsSavingLimit] = useState(false);
  const [newCatInput, setNewCatInput] = useState("");
  const [renamingIndex, setRenamingIndex] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const [styleFilter, setStyleFilter] = useState("all");
  const [artistFilter, setArtistFilter] = useState("all");
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(12);
  const portfolioTopRef = useRef<HTMLDivElement | null>(null);

  const updateStyleFilter = (val: string) => {
    setStyleFilter(val);
    setCurrentPage(1);
  };
  const updateArtistFilter = (val: string) => {
    setArtistFilter(val);
    setCurrentPage(1);
  };
  const toggleFeaturedOnly = () => {
    setFeaturedOnly((v) => !v);
    setCurrentPage(1);
  };
  const updateSearchQuery = (val: string) => {
    setSearchQuery(val);
    setCurrentPage(1);
  };
  const goToPage = (nextPage: number) => {
    setCurrentPage(nextPage);
    if (typeof window !== "undefined" && portfolioTopRef.current) {
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      portfolioTopRef.current.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "start",
      });
    }
  };
  const updatePageSize = (nextSize: number) => {
    setPageSize(nextSize);
    setCurrentPage(1);
  };

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingArtwork, setEditingArtwork] = useState<Artwork | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const featuredCount = useMemo(
    () => artworks.filter((a) => a.featured).length,
    [artworks]
  );

  // Count how many artworks belong to each category title
  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const cat of categories) {
      map.set(cat.toLowerCase(), 0);
    }
    for (const item of artworks) {
      const key = (item.categoryRef?.title || item.style || "").trim().toLowerCase();
      if (key) {
        map.set(key, (map.get(key) || 0) + 1);
      }
    }
    return map;
  }, [artworks, categories]);

  const filteredArtworks = useMemo(() => {
    return artworks.filter((item) => {
      if (featuredOnly && !item.featured) return false;
      if (styleFilter !== "all") {
        const itemCat = (item.categoryRef?.title || item.style || "").toLowerCase();
        if (itemCat !== styleFilter.toLowerCase()) return false;
      }
      if (artistFilter !== "all") {
        if (artistFilter === "unassigned") {
          if (item.artist_id || item.artist?.name) return false;
        } else if (item.artist_id !== artistFilter) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${item.title} ${item.categoryRef?.title || ""} ${item.style || ""} ${item.artist?.name || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [artworks, featuredOnly, styleFilter, artistFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredArtworks.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedArtworks = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredArtworks.slice(start, start + pageSize);
  }, [filteredArtworks, safePage, pageSize]);

  const handleAddCategory = async () => {
    const name = newCatInput.trim();
    if (!name) return;
    if (categories.some((c) => c.toLowerCase() === name.toLowerCase())) {
      setNewCatInput("");
      return;
    }
    const updated = [...categories, name];
    setNewCatInput("");
    await onSaveCategories(updated);
  };

  const handleMoveCategory = async (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= categories.length) return;
    const updated = [...categories];
    const [moved] = updated.splice(index, 1);
    updated.splice(nextIdx, 0, moved);
    await onSaveCategories(updated);
  };

  const handleCommitRename = async (oldTitle: string) => {
    const nextTitle = renameValue.trim();
    setRenamingIndex(null);
    if (!nextTitle || nextTitle === oldTitle) return;
    await onRenameCategory(oldTitle, nextTitle);
  };

  const handleStarClick = async (item: Artwork) => {
    setTogglingId(item._id);
    try {
      await onToggleFeatured(item);
    } finally {
      setTogglingId(null);
    }
  };

  const handleLimitSelect = async (nextLimit: number) => {
    if (nextLimit === featuredLimit || isSavingLimit) return;
    setIsSavingLimit(true);
    try {
      await onChangeFeaturedLimit(nextLimit);
    } finally {
      setIsSavingLimit(false);
    }
  };

  const isOverFeaturedLimit = featuredCount > featuredLimit;

  return (
    <div className="flex flex-col gap-10">
      {/* Top Action & Curation Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white/[0.03] border border-white/10 rounded-2xl p-5 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <div
            className={`px-3.5 py-2 rounded-xl border text-xs font-mono flex items-center gap-2 ${
              isOverFeaturedLimit
                ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
                : featuredCount > 0
                ? "bg-[#C5A059]/15 border-[#C5A059]/35 text-[#C5A059]"
                : "bg-white/5 border-white/10 text-white/60"
            }`}
          >
            <Star
              size={14}
              className={
                isOverFeaturedLimit
                  ? "fill-amber-300"
                  : featuredCount > 0
                  ? "fill-[#C5A059]"
                  : ""
              }
            />
            <span>
              Homepage Featured: <strong>{featuredCount} / {featuredLimit}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-white/15 bg-black/50">
            <label
              htmlFor="selected-works-limit-select"
              className="text-[10px] font-sans uppercase tracking-wider text-white/55 whitespace-nowrap"
            >
              Homepage Limit
            </label>
            <select
              id="selected-works-limit-select"
              data-testid="selected-works-limit-select"
              value={featuredLimit}
              disabled={isSavingLimit}
              onChange={(e) => void handleLimitSelect(Number(e.target.value))}
              className="min-h-[32px] bg-zinc-900 border border-white/15 focus:border-[#C5A059] rounded-lg px-2.5 py-1 text-xs font-mono text-white outline-none cursor-pointer disabled:opacity-50"
            >
              {SELECTED_WORKS_LIMIT_OPTIONS.map((opt) => (
                <option key={opt} value={opt} className="bg-zinc-950 text-white">
                  {opt} pieces
                </option>
              ))}
            </select>
          </div>

          {isOverFeaturedLimit && (
            <span className="text-[11px] font-sans text-amber-300/90">
              Showing newest {featuredLimit} starred pieces on Homepage.
            </span>
          )}

          <Link
            href="/gallery"
            target="_blank"
            className="px-3.5 py-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white/70 hover:text-white text-xs font-sans uppercase tracking-wider flex items-center gap-1.5 transition-colors"
          >
            <span>View Live Gallery</span>
            <ExternalLink size={12} />
          </Link>
        </div>

        <button
          type="button"
          data-testid="open-upload-artwork-btn"
          onClick={() => {
            setEditingArtwork(null);
            setIsModalOpen(true);
          }}
          className="min-h-[44px] bg-white text-black hover:bg-zinc-200 px-6 py-3 rounded-xl font-sans text-xs tracking-widest uppercase font-bold transition-colors flex items-center gap-2 cursor-pointer shadow-lg"
        >
          <Plus size={16} strokeWidth={2.5} />
          <span>Upload Artwork</span>
        </button>
      </div>

      {/* Gallery Sub-Header Tabs Manager (Order, Rename, Add, Safe Delete) */}
      <div className="bg-white/[0.03] border border-white/10 p-6 rounded-2xl flex flex-col gap-4">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="flex items-center gap-2.5">
            <Tag size={16} className="text-[#C5A059]" />
            <span className="font-sans text-xs uppercase tracking-widest font-bold text-white">
              Gallery Sub-Header Style Tabs ({categories.length})
            </span>
          </div>
          <span className="font-sans text-[11px] text-white/45">
            Controls tab order on{" "}
            <code className="font-mono text-white/75 bg-white/5 border border-white/10 px-1.5 py-0.5 rounded mx-0.5">/gallery</code>{" "}
            and Homepage (0-photo tabs stay hidden to public visitors automatically).
          </span>
        </div>

        <div className="flex flex-wrap gap-2.5 items-center">
          {categories.map((cat, i) => {
            const count = categoryCounts.get(cat.toLowerCase()) ?? 0;
            const isRenaming = renamingIndex === i;

            return (
              <div
                key={cat}
                className="bg-white/5 hover:bg-white/10 border border-white/15 rounded-xl px-3 py-2 flex items-center gap-1.5 transition-colors"
              >
                {isRenaming ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleCommitRename(cat);
                        } else if (e.key === "Escape") {
                          setRenamingIndex(null);
                        }
                      }}
                      className="bg-black border border-[#C5A059]/60 rounded-lg px-2.5 py-1 font-sans text-xs text-white outline-none w-36"
                    />
                    <button
                      type="button"
                      aria-label="Save style name"
                      onClick={() => void handleCommitRename(cat)}
                      className="p-1 text-emerald-400 hover:text-emerald-300 cursor-pointer"
                    >
                      <Check size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label="Cancel rename"
                      onClick={() => setRenamingIndex(null)}
                      className="p-1 text-white/40 hover:text-white cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Reorder Left/Right */}
                    <div className="flex items-center">
                      <button
                        type="button"
                        disabled={i === 0 || isSavingCategories}
                        onClick={() => void handleMoveCategory(i, -1)}
                        title="Move left"
                        aria-label={`Move ${cat} left`}
                        className="p-0.5 text-white/30 hover:text-white disabled:opacity-20 cursor-pointer"
                      >
                        <ChevronLeft size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={i === categories.length - 1 || isSavingCategories}
                        onClick={() => void handleMoveCategory(i, 1)}
                        title="Move right"
                        aria-label={`Move ${cat} right`}
                        className="p-0.5 text-white/30 hover:text-white disabled:opacity-20 cursor-pointer"
                      >
                        <ChevronRight size={13} />
                      </button>
                    </div>

                    <span className="font-sans text-xs text-white/90 font-medium px-1">
                      {cat}
                    </span>

                    <span
                      className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] ${
                        count > 0
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-white/10 text-white/40"
                      }`}
                      title={
                        count > 0
                          ? `${count} artwork(s) visible on public site`
                          : "Hidden on public site until an artwork uses this style"
                      }
                    >
                      {count}
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        setRenamingIndex(i);
                        setRenameValue(cat);
                      }}
                      title="Rename style tab"
                      aria-label={`Rename ${cat}`}
                      className="p-1 text-white/35 hover:text-[#C5A059] transition-colors cursor-pointer"
                    >
                      <Edit2 size={12} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onRequestRemoveCategory(i, count)}
                      title="Remove style tab"
                      aria-label={`Remove ${cat}`}
                      className="p-1 text-white/35 hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </>
                )}
              </div>
            );
          })}

          {/* Inline Add New Style Tag */}
          <div className="flex items-center gap-2 ml-1">
            <input
              type="text"
              placeholder="+ New Style Tab..."
              value={newCatInput}
              onChange={(e) => setNewCatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleAddCategory();
                }
              }}
              className="bg-black/60 border border-white/15 rounded-xl px-3.5 py-2 font-sans text-xs outline-none focus:border-white/50 text-white placeholder:text-white/35 w-44 transition-colors"
            />
            <button
              type="button"
              onClick={() => void handleAddCategory()}
              disabled={isSavingCategories || !newCatInput.trim()}
              title="Add Style Tab"
              aria-label="Add Style Tab"
              className="bg-white text-black p-2 rounded-xl hover:bg-zinc-200 transition-colors disabled:opacity-30 cursor-pointer"
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar for Published Artworks */}
      <div ref={portfolioTopRef} className="flex flex-col gap-5 scroll-mt-24">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h3 className="font-serif text-2xl text-white">
              Published Portfolio ({filteredArtworks.length}
              {filteredArtworks.length !== artworks.length ? ` of ${artworks.length}` : ""})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search */}
            <div className="relative">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/35" />
              <input
                type="text"
                placeholder="Search title, style, artist..."
                value={searchQuery}
                onChange={(e) => updateSearchQuery(e.target.value)}
                className="bg-black/60 border border-white/15 rounded-xl pl-9 pr-3.5 py-2 text-xs font-sans text-white placeholder:text-white/35 outline-none focus:border-white/40 w-52"
              />
            </div>

            {/* Style Filter */}
            <div className="w-44">
              <CustomSelect
                compact
                ariaLabel="Filter portfolio by style"
                value={styleFilter}
                onChange={updateStyleFilter}
                options={[
                  { value: "all", label: "All Styles" },
                  ...categories.map((c) => ({ value: c, label: c })),
                ]}
              />
            </div>

            {/* Artist Filter */}
            <div className="w-48">
              <CustomSelect
                compact
                ariaLabel="Filter portfolio by artist"
                value={artistFilter}
                onChange={updateArtistFilter}
                options={[
                  { value: "all", label: "All Artists" },
                  ...artists.map((a) => ({ value: a._id, label: a.name })),
                  { value: "unassigned", label: "Studio / Unassigned" },
                ]}
              />
            </div>

            {/* Featured Only Toggle */}
            <button
              type="button"
              onClick={toggleFeaturedOnly}
              className={`px-3.5 py-2 rounded-xl text-xs font-sans uppercase tracking-wider border transition-colors flex items-center gap-1.5 cursor-pointer ${
                featuredOnly
                  ? "bg-[#C5A059] text-black border-[#C5A059] font-bold"
                  : "bg-white/5 text-white/60 border-white/15 hover:text-white"
              }`}
            >
              <Star size={13} className={featuredOnly ? "fill-black" : ""} />
              <span>Featured</span>
            </button>
          </div>
        </div>

        {/* Portfolio Grid */}
        {filteredArtworks.length === 0 ? (
          <div className="py-16 px-6 text-center border border-dashed border-white/15 rounded-2xl flex flex-col items-center gap-4 bg-white/[0.02]">
            <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-white/40">
              <ImageIcon size={22} />
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-serif text-xl text-white">
                {artworks.length === 0
                  ? "No Tattoo Artworks Uploaded Yet"
                  : "No Artworks Match Your Filters"}
              </span>
              <p className="font-sans text-xs text-white/45 max-w-md">
                {artworks.length === 0
                  ? "Right now /gallery and Homepage Selected Works display studio starter placeholders. Upload your first tattoo photo to replace them immediately."
                  : "Try clearing the style, artist, or featured filter to see all published works."}
              </p>
            </div>
            {artworks.length === 0 ? (
              <button
                type="button"
                onClick={() => {
                  setEditingArtwork(null);
                  setIsModalOpen(true);
                }}
                className="bg-white text-black px-6 py-3 rounded-xl font-sans text-xs uppercase tracking-widest font-bold hover:bg-zinc-200 transition-colors cursor-pointer flex items-center gap-2"
              >
                <Plus size={15} />
                <span>Upload First Tattoo Photo</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setStyleFilter("all");
                  setArtistFilter("all");
                  setFeaturedOnly(false);
                  setSearchQuery("");
                  setCurrentPage(1);
                }}
                className="text-xs font-sans uppercase tracking-widest text-[#C5A059] hover:text-white underline cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-6">
              {paginatedArtworks.map((item) => {
              const imgSrc = imageUrl(item.image_url || item.image, 600);
              const isToggling = togglingId === item._id;

              return (
                <div
                  key={item._id}
                  data-testid={`artwork-card-${item._id}`}
                  className="bg-zinc-950/90 border border-white/10 hover:border-white/25 rounded-2xl overflow-hidden flex flex-col group transition-colors"
                >
                  <div className="relative aspect-[3/4] overflow-hidden bg-black">
                    <Image
                      src={imgSrc}
                      alt={item.title}
                      fill
                      sizes="(max-width: 768px) 100vw, 25vw"
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    {/* 1-Click Homepage Star Button (Always visible for touch & desktop) */}
                    <button
                      type="button"
                      disabled={isToggling}
                      onClick={() => void handleStarClick(item)}
                      title={
                        item.featured
                          ? "Featured on Homepage (click to remove from Homepage)"
                          : "Click to feature on Homepage Selected Works"
                      }
                      aria-label={
                        item.featured
                          ? `Remove ${item.title} from Homepage`
                          : `Feature ${item.title} on Homepage`
                      }
                      className={`absolute top-3 right-3 px-2.5 py-1.5 rounded-full font-sans text-[9px] font-bold tracking-widest uppercase flex items-center gap-1.5 transition-all cursor-pointer backdrop-blur-md border ${
                        item.featured
                          ? "bg-[#C5A059] text-black border-[#C5A059] shadow-lg"
                          : "bg-black/65 text-white/75 border-white/20 hover:border-[#C5A059]/60 hover:text-[#C5A059]"
                      }`}
                    >
                      <Star
                        size={11}
                        className={item.featured ? "fill-black" : ""}
                      />
                      <span>{item.featured ? "Featured" : "Feature"}</span>
                    </button>
                  </div>

                  <div className="p-4 flex flex-col gap-3 flex-1 justify-between">
                    <div className="flex flex-col gap-1">
                      <span className="font-serif text-lg font-light text-white leading-snug line-clamp-1">
                        {item.title}
                      </span>
                      <span className="font-sans text-[10px] text-emerald-400/80 uppercase tracking-widest">
                        {item.categoryRef?.title || item.style || "Custom Style"}
                      </span>
                      {item.artist?.name && (
                        <span className="font-sans text-[11px] text-white/45 flex items-center gap-1 pt-0.5">
                          <User size={11} />
                          <span>{item.artist.name}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingArtwork(item);
                          setIsModalOpen(true);
                        }}
                        title="Edit artwork"
                        className="flex-1 bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/10 px-3 py-2 rounded-xl font-sans text-[10px] uppercase tracking-widest font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Edit2 size={12} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteArtwork(item._id)}
                        title="Delete artwork"
                        aria-label={`Delete ${item.title}`}
                        className="text-white/40 hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 p-2 rounded-xl transition-colors cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            </div>

            <AdminPaginationBar
              totalItems={filteredArtworks.length}
              currentPage={safePage}
              pageSize={pageSize}
              pageSizeOptions={PORTFOLIO_PAGE_SIZE_OPTIONS}
              singularLabel="artwork"
              pluralLabel="artworks"
              ariaLabel="Portfolio pagination"
              onPageChange={goToPage}
              onPageSizeChange={updatePageSize}
            />
          </div>
        )}
      </div>

      {/* Upload / Edit Artwork Modal */}
      <EditArtworkModal
        isOpen={isModalOpen}
        artwork={editingArtwork}
        categories={categories}
        artists={artists}
        featuredCount={featuredCount}
        featuredLimit={featuredLimit}
        onClose={() => {
          setIsModalOpen(false);
          setEditingArtwork(null);
        }}
        onCreateCategory={async (name) => {
          if (!categories.some((c) => c.toLowerCase() === name.toLowerCase())) {
            await onSaveCategories([...categories, name]);
          }
        }}
        onSaved={onRefresh}
      />
    </div>
  );
}
