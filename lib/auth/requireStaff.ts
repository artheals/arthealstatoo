export type StaffRole = "admin" | "manager" | "artist";

export interface AuthenticatedStaff {
  id: string;
  authUserId: string;
  name: string;
  email: string;
  role: StaffRole;
  designation: string;
  avatarUrl: string;
  status: "active" | "on_leave" | "inactive";
  artistId: string | null;
  artistName: string | null;
}

import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type AuthFailureReason = "unauthenticated" | "not_staff" | "archived" | "inactive";

interface StaffQueryRow {
  id: string;
  auth_user_id: string | null;
  name: string;
  email: string;
  role: string;
  designation: string | null;
  avatar_url: string | null;
  status: string;
  is_archived: boolean | null;
  artist_id: string | null;
  artists: { name: string } | { name: string }[] | null;
}

const VALID_ROLES: readonly StaffRole[] = ["admin", "manager", "artist"];

function normalizeRole(role: string | null | undefined): StaffRole {
  if (role && (VALID_ROLES as readonly string[]).includes(role)) {
    return role as StaffRole;
  }
  return "artist";
}

function extractArtistName(artists: StaffQueryRow["artists"]): string | null {
  if (!artists) return null;
  if (Array.isArray(artists)) return artists[0]?.name ?? null;
  return artists.name ?? null;
}

/**
 * Resolves the currently signed-in Supabase Auth user against `public.staff`.
 * Fails closed when:
 * - No valid Supabase Auth session exists
 * - The authenticated user does not match any `public.staff` row
 * - The staff member is archived or inactive
 */
export async function getAuthenticatedStaff(): Promise<{
  staff: AuthenticatedStaff | null;
  reason: AuthFailureReason | null;
}> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user || !user.email) {
    return { staff: null, reason: "unauthenticated" };
  }

  const selectColumns = `
    id,
    auth_user_id,
    name,
    email,
    role,
    designation,
    avatar_url,
    status,
    is_archived,
    artist_id,
    artists:artist_id ( name )
  `;

  // 1. Prefer durable auth_user_id lookup
  let staffRow: StaffQueryRow | null = null;
  const byAuthId = await supabaseAdmin
    .from("staff")
    .select(selectColumns)
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!byAuthId.error && byAuthId.data) {
    staffRow = byAuthId.data as unknown as StaffQueryRow;
  } else {
    // 2. Fallback to normalized email lookup (handles pre-migration rows)
    const cleanEmail = user.email.trim().toLowerCase();
    const byEmail = await supabaseAdmin
      .from("staff")
      .select(selectColumns)
      .ilike("email", cleanEmail)
      .maybeSingle();

    if (!byEmail.error && byEmail.data) {
      staffRow = byEmail.data as unknown as StaffQueryRow;
    }
  }

  if (!staffRow) {
    return { staff: null, reason: "not_staff" };
  }

  if (staffRow.is_archived === true) {
    return { staff: null, reason: "archived" };
  }

  if (staffRow.status === "inactive") {
    return { staff: null, reason: "inactive" };
  }

  const role = normalizeRole(staffRow.role);

  // Best-effort backfill of auth_user_id and app_metadata role for RLS parity
  if (staffRow.auth_user_id !== user.id) {
    supabaseAdmin
      .from("staff")
      .update({ auth_user_id: user.id })
      .eq("id", staffRow.id)
      .then(() => undefined, () => undefined);
  }

  const currentAppRole = user.app_metadata?.role;
  const currentAppStaffId = user.app_metadata?.staff_id;
  if (currentAppRole !== role || currentAppStaffId !== staffRow.id) {
    supabaseAdmin.auth.admin
      .updateUserById(user.id, {
        app_metadata: {
          ...(user.app_metadata || {}),
          role,
          staff_id: staffRow.id,
        },
      })
      .then(() => undefined, () => undefined);
  }

  const defaultAvatar =
    role === "admin" ? "/images/branding/logo-mark.png" : "/images/artists/artist-1.png";
  const defaultDesignation =
    role === "admin"
      ? "Atelier Director & Studio Lead"
      : role === "manager"
      ? "Studio Operations Manager"
      : "Resident Artist";

  return {
    staff: {
      id: staffRow.id,
      authUserId: user.id,
      name: staffRow.name,
      email: staffRow.email.trim().toLowerCase(),
      role,
      designation: staffRow.designation || defaultDesignation,
      avatarUrl: staffRow.avatar_url || defaultAvatar,
      status:
        staffRow.status === "on_leave"
          ? "on_leave"
          : staffRow.status === "inactive"
          ? "inactive"
          : "active",
      artistId: staffRow.artist_id,
      artistName: extractArtistName(staffRow.artists),
    },
    reason: null,
  };
}

/**
 * Server-side route guard for all `/api/admin/*` endpoints.
 */
export async function requireStaff(
  allowedRoles?: readonly StaffRole[]
): Promise<
  | { ok: true; staff: AuthenticatedStaff }
  | { ok: false; response: NextResponse }
> {
  const { staff, reason } = await getAuthenticatedStaff();

  if (!staff) {
    if (reason === "archived") {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error:
              "This staff account has been archived. Please contact an atelier administrator.",
          },
          { status: 403 }
        ),
      };
    }

    if (reason === "inactive") {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "This staff account is inactive." },
          { status: 403 }
        ),
      };
    }

    if (reason === "not_staff") {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Forbidden. Account is not registered as atelier staff." },
          { status: 403 }
        ),
      };
    }

    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized. Studio authentication required." },
        { status: 401 }
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(staff.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden. Insufficient atelier permissions for this action." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, staff };
}

/**
 * Exact ownership check for artist-scoped bookings (no substring `.includes()` leaks).
 */
export function isBookingOwnedByArtist(
  booking: {
    referred_by_staff_id?: string | null;
    referred_by_email?: string | null;
    referred_by_name?: string | null;
    preferred_artist?: string | null;
  },
  staff: AuthenticatedStaff
): boolean {
  if (booking.referred_by_staff_id && booking.referred_by_staff_id === staff.id) {
    return true;
  }

  const staffEmail = staff.email.trim().toLowerCase();
  const refEmail = booking.referred_by_email?.trim().toLowerCase();
  if (refEmail && refEmail === staffEmail) {
    return true;
  }

  const staffName = staff.name.trim().toLowerCase();
  const linkedArtistName = staff.artistName?.trim().toLowerCase() || "";
  const refName = booking.referred_by_name?.trim().toLowerCase() || "";
  const prefArtist = booking.preferred_artist?.trim().toLowerCase() || "";

  if (refName && (refName === staffName || (linkedArtistName && refName === linkedArtistName))) {
    return true;
  }

  if (
    prefArtist &&
    (prefArtist === staffName || (linkedArtistName && prefArtist === linkedArtistName))
  ) {
    return true;
  }

  return false;
}
