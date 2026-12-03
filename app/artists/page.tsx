import { Suspense } from "react";
import ArtistsClient from "./ArtistsClient";
import { getAllArtists, type Artist } from "@/lib/supabase/queries";

const STATIC_ARTISTS: Artist[] = [
  {
    _id: "a1",
    name: "Valentina",
    specialty: "High-Contrast Blackwork",
    bio: "Valentina approaches skin like an architect approaches concrete — with precision, patience, and an obsession for structure. Her blackwork pieces are built to age beautifully, with contrast that holds for decades.",
  },
  {
    _id: "a2",
    name: "Erik",
    specialty: "Micro-Precision Realism",
    bio: "Erik's portraits stop people mid-sentence. His micro-realism captures not just likeness, but expression — the kind of detail that makes strangers ask 'who did this?' Every piece starts with a long conversation, never a stencil.",
  },
  {
    _id: "a3",
    name: "Julian R.",
    specialty: "Neo-Traditional & Anatomical Vision",
    bio: "Julian bridges old-school tradition with modern composition. His neo-traditional work has a rhythm to it — bold lines that flow with the body's natural contours, and color palettes that feel both timeless and alive.",
  },
];

const STATIC_IMAGES: Record<string, string> = {
  "a1": "/images/artists/artist-2.png",
  "a2": "/images/artists/artist-1.png",
  "a3": "/images/artists/artist-3.png",
};

const STATIC_ORIGINS: Record<string, string> = {
  "a1": "Berlin Residency",
  "a2": "London Residency",
  "a3": "Paris Residency",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function ArtistsPage() {
  let artists: Artist[] = [];
  let useFallback = false;

  try {
    artists = await getAllArtists();
    if (artists.length === 0) {
      artists = STATIC_ARTISTS;
      useFallback = true;
    }
  } catch {
    artists = STATIC_ARTISTS;
    useFallback = true;
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <ArtistsClient
        artists={artists}
        staticImages={useFallback ? STATIC_IMAGES : {}}
        staticOrigins={useFallback ? STATIC_ORIGINS : {}}
      />
    </Suspense>
  );
}
