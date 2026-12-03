import { Suspense } from "react";
import GalleryClient from "./GalleryClient";
import { getAllArtwork, getAllCategories, type Artwork, type Category } from "@/lib/supabase/queries";

// Static fallback items displayed when database has no content yet
const STATIC_FALLBACK: Artwork[] = [
  { _id: "s1", title: "Black & Grey Realism", style: "realism", image: { asset: { _ref: "" } }, artist: { name: "Master Erik" }, featured: true, description: "" },
  { _id: "s2", title: "Neo-Traditional", style: "illustrative", image: { asset: { _ref: "" } }, artist: { name: "Master Julian R." }, featured: false, description: "" },
  { _id: "s3", title: "Fine Line Micro-Realism", style: "fineline", image: { asset: { _ref: "" } }, artist: { name: "Master Valentina" }, featured: true, description: "" },
  { _id: "s4", title: "Surrealist Vision", style: "realism", image: { asset: { _ref: "" } }, artist: { name: "Master Erik" }, featured: false, description: "" },
  { _id: "s5", title: "Japanese Neo-Traditional", style: "illustrative", image: { asset: { _ref: "" } }, artist: { name: "Master Julian R." }, featured: false, description: "" },
  { _id: "s6", title: "Botanical Fine Line", style: "fineline", image: { asset: { _ref: "" } }, artist: { name: "Master Valentina" }, featured: false, description: "" },
];

const STATIC_IMAGES: Record<string, string> = {
  "s1": "/images/selected-works/heart.png",
  "s2": "/images/selected-works/hannya.png",
  "s3": "/images/selected-works/hummingbird.png",
  "s4": "/images/selected-works/eye.png",
  "s5": "/images/selected-works/dragon.png",
  "s6": "/images/selected-works/flora.png",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function GalleryPage() {
  let artworks: Artwork[] = [];
  let categories: Category[] = [];
  let useFallback = false;

  try {
    const [fetchedArtworks, fetchedCategories] = await Promise.all([
      getAllArtwork(),
      getAllCategories(),
    ]);

    artworks = fetchedArtworks;
    categories = fetchedCategories;

    if (artworks.length === 0) {
      artworks = STATIC_FALLBACK;
      useFallback = true;
    }
  } catch {
    artworks = STATIC_FALLBACK;
    useFallback = true;
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <GalleryClient
        artworks={artworks}
        categories={categories}
        staticImages={useFallback ? STATIC_IMAGES : {}}
      />
    </Suspense>
  );
}
