import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireStaff } from "@/lib/auth/requireStaff";

interface LeaderboardEntry {
  id?: string;
  name: string;
  email: string;
  role: string;
  designation: string;
  avatarUrl: string;
  isArchived: boolean;
  totalReferred: number;
  confirmedCount: number;
  completedCount: number;
  pendingCount: number;
  cancelledCount: number;
  recentBookings: {
    ref: string;
    clientName: string;
    date: string;
    status: string;
    source: string;
  }[];
}

export async function GET() {
  const auth = await requireStaff(["admin", "manager"]);
  if (!auth.ok) return auth.response;

  try {
    const [bookingsRes, staffRes] = await Promise.all([
      supabaseAdmin
        .from("bookings")
        .select(
          "id, booking_ref, client_name, booking_source, requested_date, status, is_archived, referred_by_name, referred_by_email, referred_by_staff_id, submitted_at, preferred_artist"
        )
        .eq("is_archived", false)
        .order("submitted_at", { ascending: false }),
      supabaseAdmin
        .from("staff")
        .select("id, name, email, role, designation, avatar_url, status, is_archived"),
    ]);

    if (bookingsRes.error) {
      throw new Error(bookingsRes.error.message);
    }

    const allBookings = bookingsRes.data || [];
    const allStaff = staffRes.data || [];

    // Aggregate by durable staff ID first (prevents splitting stats if staff email changes)
    const statsByKey: Record<string, LeaderboardEntry> = {};
    const emailToKey = new Map<string, string>();
    const nameToKey = new Map<string, string>();

    for (const s of allStaff) {
      const staffKey = `staff:${s.id}`;
      const normEmail = s.email.trim().toLowerCase();
      const normName = s.name.trim().toLowerCase();
      statsByKey[staffKey] = {
        id: s.id,
        name: s.name,
        email: normEmail,
        role: s.role,
        designation: s.designation || "Resident Artist",
        avatarUrl: s.avatar_url || "/images/artists/artist-1.png",
        isArchived: s.is_archived === true,
        totalReferred: 0,
        confirmedCount: 0,
        completedCount: 0,
        pendingCount: 0,
        cancelledCount: 0,
        recentBookings: [],
      };
      emailToKey.set(normEmail, staffKey);
      if (!nameToKey.has(normName)) {
        nameToKey.set(normName, staffKey);
      }
    }

    let directStudioCount = 0;
    let totalAttributed = 0;

    for (const b of allBookings) {
      const refStaffId = b.referred_by_staff_id;
      const refEmail = b.referred_by_email?.toLowerCase().trim() || "";
      const refName = b.referred_by_name?.trim() || "";

      if (refStaffId || refEmail || refName) {
        totalAttributed++;

        const key =
          (refStaffId && statsByKey[`staff:${refStaffId}`] ? `staff:${refStaffId}` : null) ||
          (refEmail ? emailToKey.get(refEmail) : null) ||
          (refName ? nameToKey.get(refName.toLowerCase()) : null) ||
          `ext:${refEmail || refName.toLowerCase()}`;

        if (!statsByKey[key]) {
          statsByKey[key] = {
            name: refName || refEmail || "Studio Staff",
            email: refEmail,
            role: "artist",
            designation: "Staff Contributor",
            avatarUrl: "/images/artists/artist-1.png",
            isArchived: false,
            totalReferred: 0,
            confirmedCount: 0,
            completedCount: 0,
            pendingCount: 0,
            cancelledCount: 0,
            recentBookings: [],
          };
        }

        const stat = statsByKey[key];
        stat.totalReferred += 1;
        if (b.status === "confirmed") stat.confirmedCount += 1;
        else if (b.status === "completed") stat.completedCount += 1;
        else if (b.status === "pending") stat.pendingCount += 1;
        else if (b.status === "cancelled") stat.cancelledCount += 1;

        if (stat.recentBookings.length < 5) {
          stat.recentBookings.push({
            ref: b.booking_ref,
            clientName: b.client_name,
            date: b.requested_date,
            status: b.status,
            source: b.booking_source,
          });
        }
      } else {
        directStudioCount++;
      }
    }

    // Hide archived staff with zero historical referrals; retain archived contributors with history
    const leaderboard = Object.values(statsByKey)
      .filter((entry) => !entry.isArchived || entry.totalReferred > 0)
      .map((entry) => {
        const activeSessions = entry.confirmedCount + entry.completedCount;
        const conversionRate =
          entry.totalReferred > 0
            ? Math.round((activeSessions / entry.totalReferred) * 100)
            : 0;
        return {
          ...entry,
          conversionRate,
        };
      })
      .sort((a, b) => {
        if (b.totalReferred !== a.totalReferred) {
          return b.totalReferred - a.totalReferred;
        }
        return b.completedCount - a.completedCount;
      });

    const totalBookings = allBookings.length;
    const totalConfirmed = allBookings.filter((b) => b.status === "confirmed").length;
    const totalCompleted = allBookings.filter((b) => b.status === "completed").length;
    const totalPending = allBookings.filter((b) => b.status === "pending").length;

    return NextResponse.json({
      summary: {
        totalBookings,
        totalAttributed,
        directStudioCount,
        totalConfirmed,
        totalCompleted,
        totalPending,
      },
      leaderboard,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to compute analytics";
    console.error("Error generating analytics:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
