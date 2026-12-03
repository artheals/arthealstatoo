import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getClientIp, checkRateLimit, adminAuthLimiter } from "@/lib/ratelimit";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedStaff } from "@/lib/auth/requireStaff";

async function clearLegacyCookies() {
  const cookieStore = await cookies();
  cookieStore.delete("artheals_admin_token");
  cookieStore.delete("artheals_admin_user");
}

export async function POST(req: Request) {
  try {
    // Only exempt local dev without proxy headers; never trust spoofable X-Forwarded-For: 127.0.0.1 in production
    const hasForwarded = Boolean(req.headers.get("x-forwarded-for"));
    const skipRateLimit = process.env.NODE_ENV === "development" && !hasForwarded;

    if (!skipRateLimit) {
      const ip = getClientIp(req);
      const rl = checkRateLimit(`auth:${ip}`, adminAuthLimiter);
      if (!rl.success) {
        return NextResponse.json(
          {
            error: `Too many login attempts. Please wait ${rl.reset} seconds before trying again.`,
          },
          { status: 429 }
        );
      }
    }

    const body = (await req.json().catch(() => ({}))) as {
      email?: unknown;
      password?: unknown;
    };

    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    // Verify authenticated user is an active, non-archived atelier staff member.
    // Fail closed and immediately revoke session cookies if not authorized.
    const { staff, reason } = await getAuthenticatedStaff();

    if (!staff) {
      await supabase.auth.signOut();
      await clearLegacyCookies();

      const message =
        reason === "archived"
          ? "This staff account has been archived. Please contact an atelier administrator."
          : reason === "inactive"
          ? "This staff account is currently inactive. Please contact an atelier administrator."
          : "This account is not authorized to access the Atelier Dashboard.";

      return NextResponse.json({ error: message }, { status: 403 });
    }

    // Clean up any deprecated insecure cookies from older versions
    await clearLegacyCookies();

    return NextResponse.json({
      success: true,
      message: "Authenticated via Supabase Auth",
      user: {
        id: staff.id,
        name: staff.name,
        email: staff.email,
        role: staff.role,
        designation: staff.designation,
        avatarUrl: staff.avatarUrl,
      },
    });
  } catch (err: unknown) {
    console.error("Auth error:", err);
    return NextResponse.json(
      { error: "Authentication failed. Server error." },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const { staff, reason } = await getAuthenticatedStaff();

    if (!staff) {
      if (reason === "archived" || reason === "inactive" || reason === "not_staff") {
        const supabase = await createServerSupabaseClient();
        await supabase.auth.signOut();
      }
      await clearLegacyCookies();
      return NextResponse.json({ authenticated: false, user: null });
    }

    return NextResponse.json({
      authenticated: true,
      user: {
        id: staff.id,
        name: staff.name,
        email: staff.email,
        role: staff.role,
        designation: staff.designation,
        avatarUrl: staff.avatarUrl,
      },
    });
  } catch {
    return NextResponse.json({ authenticated: false, user: null });
  }
}

export async function DELETE() {
  try {
    await clearLegacyCookies();
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
  } catch {
    // Ignore sign-out errors
  }
  return NextResponse.json({ success: true });
}
