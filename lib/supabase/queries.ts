import { supabase } from "./client";
import {
  DEFAULT_SELECTED_WORKS_LIMIT,
  normalizeSelectedWorksLimit,
} from "@/lib/selected-works";
import type {
  Category,
  Artwork,
  Artist,
  HealingProject,
  SiteSettings,
  Booking,
  Aftercare,
} from "@/types/supabase";

export type {
  Category,
  Artwork,
  Artist,
  HealingProject,
  SiteSettings,
  Booking,
  Aftercare,
};

// Clean domain types with backward-compatible aliases
export type SanityCategory = Category;
export type SanityArtwork = Artwork;
export type SanityArtist = Artist;
export type SanityHealingProject = HealingProject;
export type SanitySiteSettings = SiteSettings;
export type SanityBooking = Booking;
export type SanityAftercare = Aftercare;

// ─── Image URL Helper ─────────────────────────────────────────────────────────

export function imageUrl(
  source: string | { url?: string; asset?: { _ref: string; url?: string } } | null | undefined,
  _width?: number
): string {
  void _width;
  if (!source) return "/images/hero.png";

  if (typeof source === "string") {
    if (source.startsWith("http://") || source.startsWith("https://") || source.startsWith("/")) {
      return source;
    }
    const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
    if (!baseUrl) return "/images/hero.png";
    // Relative bucket path like "artworks/abc.jpg"
    return `${baseUrl}/storage/v1/object/public/${source}`;
  }

  // Object with url property
  if (source.url && typeof source.url === "string") {
    return source.url;
  }

  return "/images/hero.png";
}

// ─── Category Queries ─────────────────────────────────────────────────────────

export async function getAllCategories(_useCdn?: boolean): Promise<Category[]> {
  void _useCdn;
  try {
    const { data, error } = await supabase
      .from("categories")
      .select("id, title, sort_order")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (error || !data) {
      console.warn("Could not fetch categories from Supabase:", error?.message);
      return [];
    }

    return data.map((c) => ({
      _id: c.id,
      title: c.title,
      order: c.sort_order,
    }));
  } catch (err) {
    console.error("Error in getAllCategories:", err);
    return [];
  }
}

// ─── Site Settings Queries ───────────────────────────────────────────────────

export async function getSiteSettings(_useCdn?: boolean): Promise<SiteSettings | null> {
  void _useCdn;
  try {
    const { data, error } = await supabase
      .from("site_settings")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      console.warn("Could not fetch site settings from Supabase:", error?.message);
      return null;
    }

    return {
      studioName: data.studio_name,
      tagline: data.tagline ?? undefined,
      phone: data.phone ?? undefined,
      email: data.email ?? undefined,
      address: data.address ?? undefined,
      googleMapsUrl: data.google_maps_url ?? undefined,
      hours: data.hours ?? undefined,
      openTime: data.open_time ?? undefined,
      closeTime: data.close_time ?? undefined,
      isTemporarilyClosed: data.is_temporarily_closed,
      closureReason: data.closure_reason ?? undefined,
      closedDays: data.closed_days ?? [],
      slotDuration: data.slot_duration,
      bufferMinutes: data.buffer_minutes,
      maxBookingsPerSlot: data.max_bookings_per_slot,
      blockedDates: data.blocked_dates ?? [],
      instagram: data.instagram ?? undefined,
      facebook: data.facebook ?? undefined,
      hero_image_url: data.hero_image_url ?? undefined,
      editorial_image_url: data.editorial_image_url ?? undefined,
      studio_image_url: data.studio_image_url ?? undefined,
      studio_page_interior_image_url: data.studio_page_interior_image_url ?? undefined,
      studio_page_workstation_image_url: data.studio_page_workstation_image_url ?? undefined,
      selectedWorksLimit: normalizeSelectedWorksLimit(data.selected_works_limit),
      heroImage: data.hero_image_url ? { url: data.hero_image_url } : undefined,
      editorialImage: data.editorial_image_url ? { url: data.editorial_image_url } : undefined,
      studioImage: data.studio_image_url ? { url: data.studio_image_url } : undefined,
      studioPageInteriorImage: data.studio_page_interior_image_url ? { url: data.studio_page_interior_image_url } : undefined,
      studioPageWorkstationImage: data.studio_page_workstation_image_url ? { url: data.studio_page_workstation_image_url } : undefined,
    };
  } catch (err) {
    console.error("Error in getSiteSettings:", err);
    return null;
  }
}

// ─── Artwork Queries ──────────────────────────────────────────────────────────

interface ArtworkRelationRow {
  id: string;
  title: string;
  style: string | null;
  category_id?: string | null;
  artist_id?: string | null;
  image_url: string;
  featured?: boolean;
  description: string | null;
  categories?: { title: string } | { title: string }[] | null;
  artists?: { name: string } | { name: string }[] | null;
}

function unwrapSingle<T>(rel: T | T[] | null | undefined): T | undefined {
  if (!rel) return undefined;
  return Array.isArray(rel) ? rel[0] : rel;
}

export async function getAllArtwork(_useCdn?: boolean): Promise<Artwork[]> {
  void _useCdn;
  try {
    const { data, error } = await supabase
      .from("artworks")
      .select(`
        id,
        title,
        style,
        category_id,
        artist_id,
        image_url,
        featured,
        description,
        categories ( title ),
        artists ( name )
      `)
      .order("created_at", { ascending: false });

    if (error || !data) {
      console.warn("Could not fetch artworks from Supabase:", error?.message);
      return [];
    }

    return (data as unknown as ArtworkRelationRow[]).map((item) => {
      const cat = unwrapSingle(item.categories);
      const art = unwrapSingle(item.artists);
      return {
        _id: item.id,
        title: item.title,
        style: item.style ?? undefined,
        category_id: item.category_id ?? undefined,
        artist_id: item.artist_id ?? undefined,
        image: item.image_url,
        image_url: item.image_url,
        description: item.description ?? undefined,
        featured: item.featured,
        categoryRef: cat?.title ? { title: cat.title } : undefined,
        artist: art?.name ? { name: art.name } : undefined,
      };
    });
  } catch (err) {
    console.error("Error in getAllArtwork:", err);
    return [];
  }
}

export async function getFeaturedArtwork(
  _useCdn?: boolean,
  limit = DEFAULT_SELECTED_WORKS_LIMIT
): Promise<Artwork[]> {
  void _useCdn;
  const safeLimit = Math.max(1, Math.min(24, Math.floor(limit) || DEFAULT_SELECTED_WORKS_LIMIT));
  try {
    const { data, error } = await supabase
      .from("artworks")
      .select(`
        id,
        title,
        style,
        category_id,
        artist_id,
        image_url,
        description,
        categories ( title ),
        artists ( name )
      `)
      .eq("featured", true)
      .order("created_at", { ascending: false })
      .limit(safeLimit);

    if (error || !data) {
      return [];
    }

    return (data as unknown as ArtworkRelationRow[]).map((item) => {
      const cat = unwrapSingle(item.categories);
      const art = unwrapSingle(item.artists);
      return {
        _id: item.id,
        title: item.title,
        style: item.style ?? undefined,
        category_id: item.category_id ?? undefined,
        artist_id: item.artist_id ?? undefined,
        image: item.image_url,
        image_url: item.image_url,
        description: item.description ?? undefined,
        featured: true,
        categoryRef: cat?.title ? { title: cat.title } : undefined,
        artist: art?.name ? { name: art.name } : undefined,
      };
    });
  } catch (err) {
    console.error("Error in getFeaturedArtwork:", err);
    return [];
  }
}

// ─── Artist Queries ───────────────────────────────────────────────────────────

export async function getAllArtists(_useCdn?: boolean): Promise<Artist[]> {
  void _useCdn;
  try {
    const { data, error } = await supabase
      .from("artists")
      .select("id, name, specialty, bio, avatar_url, instagram")
      .order("created_at", { ascending: true });

    if (error || !data) {
      console.warn("Could not fetch artists from Supabase:", error?.message);
      return [];
    }

    return data.map((a) => ({
      _id: a.id,
      name: a.name,
      specialty: a.specialty,
      bio: a.bio ?? undefined,
      avatar: a.avatar_url ?? "/images/artists/artist-1.png",
      avatar_url: a.avatar_url ?? "/images/artists/artist-1.png",
      instagram: a.instagram ?? undefined,
    }));
  } catch (err) {
    console.error("Error in getAllArtists:", err);
    return [];
  }
}

// ─── Healing Projects Queries ─────────────────────────────────────────────────

export async function getAllHealingProjects(_useCdn?: boolean): Promise<HealingProject[]> {
  void _useCdn;
  try {
    const { data, error } = await supabase
      .from("healing_projects")
      .select("id, title, subtitle, slug, cover_image_url, excerpt, content, published_at")
      .order("published_at", { ascending: false });

    if (error || !data) {
      console.warn("Could not fetch healing projects from Supabase:", error?.message);
      return [];
    }

    return data.map((p) => ({
      _id: p.id,
      title: p.title,
      subtitle: p.subtitle ?? undefined,
      slug: { current: p.slug },
      coverImage: p.cover_image_url ?? "/images/healing-projects-editorial.png",
      cover_image_url: p.cover_image_url ?? "/images/healing-projects-editorial.png",
      excerpt: p.excerpt ?? undefined,
      content: p.content,
      publishedAt: p.published_at,
    }));
  } catch (err) {
    console.error("Error in getAllHealingProjects:", err);
    return [];
  }
}

export async function getHealingProjectBySlug(slug: string): Promise<HealingProject | null> {
  if (!slug) return null;
  try {
    const { data, error } = await supabase
      .from("healing_projects")
      .select("id, title, subtitle, slug, cover_image_url, excerpt, content, published_at")
      .eq("slug", slug)
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return {
      _id: data.id,
      title: data.title,
      subtitle: data.subtitle ?? undefined,
      slug: { current: data.slug },
      coverImage: data.cover_image_url ?? "/images/healing-projects-editorial.png",
      cover_image_url: data.cover_image_url ?? "/images/healing-projects-editorial.png",
      excerpt: data.excerpt ?? undefined,
      content: data.content,
      publishedAt: data.published_at,
    };
  } catch (err) {
    console.error("Error in getHealingProjectBySlug:", err);
    return null;
  }
}

// ─── Aftercare Queries ───────────────────────────────────────────────────────

export async function getAllAftercare(_useCdn?: boolean): Promise<Aftercare[]> {
  void _useCdn;
  try {
    const { data, error } = await supabase
      .from("aftercare")
      .select("id, title, stage, instructions, warning_note, sort_order")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (error || !data) {
      console.warn("Could not fetch aftercare from Supabase:", error?.message);
      return [];
    }

    return data.map((a) => ({
      _id: a.id,
      title: a.title,
      stage: a.stage,
      instructions: a.instructions ?? [],
      warningNote: a.warning_note ?? undefined,
    }));
  } catch (err) {
    console.error("Error in getAllAftercare:", err);
    return [];
  }
}

// ─── Booking Queries ─────────────────────────────────────────────────────────

export async function getAllBookings(): Promise<Booking[]> {
  try {
    const { data, error } = await supabase
      .from("bookings")
      .select("*")
      .order("submitted_at", { ascending: false });

    if (error || !data) {
      console.warn("Could not fetch bookings from Supabase:", error?.message);
      return [];
    }

    return data.map((b) => ({
      _id: b.id,
      bookingRef: b.booking_ref,
      clientName: b.client_name,
      clientEmail: b.client_email ?? undefined,
      clientPhone: b.client_phone ?? undefined,
      bookingSource: b.booking_source,
      requestedDate: b.requested_date,
      requestedTimeSlot: b.requested_time_slot,
      preferredArtist: b.preferred_artist ?? undefined,
      placement: b.placement ?? undefined,
      size: b.size ?? undefined,
      concept: b.concept ?? undefined,
      referenceImage: b.reference_image_url ? { url: b.reference_image_url } : undefined,
      reference_image_url: b.reference_image_url ?? undefined,
      status: b.status,
      isArchived: b.is_archived,
      archivedAt: b.archived_at ?? undefined,
      adminNotes: b.admin_notes ?? undefined,
      submittedAt: b.submitted_at,
      confirmedAt: b.confirmed_at ?? undefined,
      notificationLog: b.notification_log ? JSON.stringify(b.notification_log) : undefined,
    }));
  } catch (err) {
    console.error("Error in getAllBookings:", err);
    return [];
  }
}

export async function getBookingsForDate(date: string): Promise<Booking[]> {
  try {
    const { data, error } = await supabase
      .from("bookings")
      .select("id, requested_date, requested_time_slot, status, preferred_artist")
      .eq("requested_date", date)
      .in("status", ["pending", "confirmed"])
      .eq("is_archived", false);

    if (error || !data) {
      return [];
    }

    return data.map((b) => ({
      _id: b.id,
      clientName: "",
      requestedDate: b.requested_date,
      requestedTimeSlot: b.requested_time_slot,
      status: b.status,
      preferredArtist: b.preferred_artist ?? undefined,
    }));
  } catch (err) {
    console.error("Error in getBookingsForDate:", err);
    return [];
  }
}
