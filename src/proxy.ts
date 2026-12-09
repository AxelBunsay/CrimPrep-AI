import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getSupabaseConfig } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  const config = getSupabaseConfig();

  if (!config) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        // Forward refreshed tokens to this request's Server Components as well as the browser.
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        const previousCookies = response.cookies.getAll();
        response = NextResponse.next({ request });
        previousCookies.forEach(cookie => response.cookies.set(cookie));
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const pathname = request.nextUrl.pathname;
  const protectedRoots = ["/dashboard", "/subjects", "/library", "/notes", "/review", "/settings", "/assessments", "/analytics", "/adaptive", "/rating", "/mock-exams", "/question-quality", "/flashcards", "/mistakes", "/update-password"];
  const isProtected = protectedRoots.some(root => pathname === root || pathname.startsWith(`${root}/`));
  const isAuthPage = pathname === "/login" || pathname === "/register";

  if (isProtected && !data.user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    const redirect = NextResponse.redirect(loginUrl);
    response.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie));
    redirect.headers.set("Cache-Control", "private, no-store, max-age=0");
    return redirect;
  }

  if (isAuthPage && data.user) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";
    const redirect = NextResponse.redirect(dashboardUrl);
    response.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie));
    redirect.headers.set("Cache-Control", "private, no-store, max-age=0");
    return redirect;
  }

  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export const config = {
  matcher: ["/dashboard/:path*", "/subjects/:path*", "/library/:path*", "/notes/:path*", "/review/:path*", "/settings/:path*", "/assessments/:path*", "/analytics/:path*", "/adaptive/:path*", "/rating/:path*", "/mock-exams/:path*", "/question-quality/:path*", "/flashcards/:path*", "/mistakes/:path*", "/login", "/register", "/forgot-password", "/update-password"],
};
