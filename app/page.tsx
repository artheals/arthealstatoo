import HomeClient from "./HomeClient";
import type { SelectedWorkCarouselItem } from "@/components/home/SelectedWorksCarousel";
import type { HomeMasterItem } from "@/components/home/MastersCarousel";
import {
  getFeaturedArtwork,
  getAllArtwork,
  getAllArtists,
  getAllCategories,
  getAllHealingProjects,
  imageUrl,
} from "@/lib/supabase/queries";
import { getCachedSiteSettings } from "@/lib/supabase/server-queries";
import { normalizeSelectedWorksLimit } from "@/lib/selected-works";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const STATIC_SELECTED_WORKS: SelectedWorkCarouselItem[] = [
  { id: "s1", src: "/images/selected-works/heart.png", title: "Black & Grey Realism", category: "Realism" },
  { id: "s2", src: "/images/selected-works/hannya.png", title: "Neo-Traditional Mask", category: "Neo-Traditional" },
  { id: "s3", src: "/images/selected-works/hummingbird.png", title: "Fine Line Micro-Realism", category: "Fine Line" },
  { id: "s4", src: "/images/selected-works/eye.png", title: "Surrealist Vision", category: "Surrealism" },
  { id: "s5", src: "/images/selected-works/dragon.png", title: "Japanese Dragon", category: "Neo-Traditional" },
  { id: "s6", src: "/images/selected-works/flora.png", title: "Botanical Fine Line", category: "Fine Line" },
];

const STATIC_MASTERS: HomeMasterItem[] = [
  {
    id: "01",
    name: "Erik",
    role: "Resident Artist",
    image: "/images/artists/artist-1.png",
    specs: { focus: "Micro-Precision Realism", status: "Waitlist Only" },
  },
  {
    id: "02",
    name: "Valentina",
    role: "Senior Artist",
    image: "/images/artists/artist-2.png",
    specs: { focus: "High-Contrast Blackwork", status: "Booking Q4" },
  },
  {
    id: "03",
    name: "Julian R.",
    role: "Neo-Traditional Specialist",
    image: "/images/artists/artist-3.png",
    specs: { focus: "Anatomical Vision", status: "Available" },
  },
];

export default async function HomePage() {
  const [catsRes, settingsRes, featuredRes, artistsRes, storiesRes] = await Promise.allSettled([
    getAllCategories(),
    getCachedSiteSettings(),
    getFeaturedArtwork(undefined, 12),
    getAllArtists(),
    getAllHealingProjects(),
  ]);

  const categoriesData = catsRes.status === "fulfilled" ? catsRes.value : [];
  const siteSettings = settingsRes.status === "fulfilled" ? settingsRes.value : null;
  const featuredData = featuredRes.status === "fulfilled" ? featuredRes.value : [];
  const artistsData = artistsRes.status === "fulfilled" ? artistsRes.value : [];
  const storiesData = storiesRes.status === "fulfilled" ? storiesRes.value : [];

  const selectedWorksLimit = normalizeSelectedWorksLimit(siteSettings?.selectedWorksLimit);

  // Fallback to latest real uploads when no pieces are explicitly starred as Featured
  let artworkSource = featuredData.slice(0, selectedWorksLimit);
  if (artworkSource.length === 0) {
    try {
      artworkSource = (await getAllArtwork()).slice(0, selectedWorksLimit);
    } catch {
      artworkSource = [];
    }
  }

  const featuredWorks: SelectedWorkCarouselItem[] =
    artworkSource.length > 0
      ? artworkSource.map((item, idx) => ({
          id: item._id,
          src:
            imageUrl(item.image_url || item.image, 900) ||
            STATIC_SELECTED_WORKS[idx % STATIC_SELECTED_WORKS.length].src,
          title: item.title,
          category: item.categoryRef?.title || item.style || "Custom Style",
          artist: item.artist?.name,
          description: item.description,
        }))
      : STATIC_SELECTED_WORKS;

  const categories =
    categoriesData.length > 0 ? ["All", ...categoriesData.map((c) => c.title)] : [];

  const masters: HomeMasterItem[] =
    artistsData.length > 0
      ? artistsData.map((a, idx) => ({
          id: a._id || `0${idx + 1}`,
          name: a.name,
          role: "Resident Artist",
          image:
            imageUrl(a.avatar_url || a.avatar, 800) ||
            STATIC_MASTERS[idx % STATIC_MASTERS.length].image,
          specs: {
            focus: a.specialty || "Custom Tattooing",
            status: "Available",
          },
        }))
      : STATIC_MASTERS;

  const healingStories = storiesData.slice(0, 6);

  const heroSource = siteSettings?.hero_image_url || siteSettings?.heroImage;
  const heroBgImage = heroSource ? imageUrl(heroSource, 1920) : "/images/hero/stupa.jpg";

  const studioSource = siteSettings?.studio_image_url || siteSettings?.studioImage;
  const studioBgImage = studioSource
    ? imageUrl(studioSource, 1200)
    : "/images/studio/sanctuary-architectural.png";

  return (
    <HomeClient
      featuredWorks={featuredWorks}
      categories={categories}
      masters={masters}
      siteSettings={siteSettings}
      healingStories={healingStories}
      heroBgImage={heroBgImage}
      studioBgImage={studioBgImage}
    />
  );
}
