import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Next.js 16 Proxy (replaces deprecated middleware.ts).
 * Refreshes Supabase SSR auth cookies and performs an optimistic session gate
 * on `/api/admin/*` (excluding `/api/admin/auth`).
 *
 * Full role & staff-status authorization is enforced inside every Route Handler
 * via `requireStaff()` in `lib/auth/requireStaff.ts`.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    if (pathname.startsWith("/api/admin") && pathname !== "/api/admin/auth") {
      return NextResponse.json(
        { error: "Server auth configuration error." },
        { status: 500 }
      );
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({
          request: {
            headers: request.headers,
          },
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (pathname.startsWith("/api/admin") && pathname !== "/api/admin/auth" && !user) {
    return NextResponse.json(
      { error: "Unauthorized. Studio authentication required." },
      { status: 401 }
    );
  }

  return response;
}

export const config = {
  matcher: ["/api/admin/:path*", "/admin/:path*"],
};
