import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { getSupabaseConfig } from "@/lib/supabase/config";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const otpType = request.nextUrl.searchParams.get("type");
  const requestedNext = request.nextUrl.searchParams.get("next") ?? "/dashboard";
  const next = requestedNext === "/update-password" ? "/update-password" : "/dashboard";
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || request.nextUrl.origin;
  let appOrigin: string;
  try {
    const parsedSiteUrl = new URL(configuredSiteUrl);
    if ((parsedSiteUrl.protocol !== "http:" && parsedSiteUrl.protocol !== "https:") || parsedSiteUrl.username || parsedSiteUrl.password) {
      throw new Error("invalid site URL");
    }
    appOrigin = parsedSiteUrl.origin;
  } catch {
    const response = NextResponse.redirect(new URL("/login?auth_error=configuration", request.url));
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }

  const config = code || tokenHash ? getSupabaseConfig() : null;
  let redirectResponse: NextResponse | null = null;
  let authClient: ReturnType<typeof createServerClient> | null = null;
  if (config) {
    const cookieStore = await cookies();
    redirectResponse = NextResponse.redirect(new URL(next, appOrigin));
    redirectResponse.headers.set("Cache-Control", "private, no-store, max-age=0");
    redirectResponse.headers.set("Referrer-Policy", "no-referrer");
    authClient = createServerClient(config.url, config.key, {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
            redirectResponse?.cookies.set(name, value, options);
          });
          Object.entries(headers ?? {}).forEach(([name, value]) => redirectResponse?.headers.set(name, value));
        },
      },
    });
  }
  if (authClient && redirectResponse) {
    if (code) {
      const { data, error } = await authClient.auth.exchangeCodeForSession(code);
      if (!error && data.session) {
        return redirectResponse;
      }
    }

    if (tokenHash && otpType) {
      const supportedTypes = ["signup", "invite", "magiclink", "recovery", "email_change", "email"] as const;
      if (supportedTypes.includes(otpType as (typeof supportedTypes)[number])) {
        const { data, error } = await authClient.auth.verifyOtp({
          token_hash: tokenHash,
          type: otpType as (typeof supportedTypes)[number],
        });
        if (!error && data.session) {
          return redirectResponse;
        }
      }
    }
  } else if (code || tokenHash) {
    const response = NextResponse.redirect(new URL("/login?auth_error=configuration", appOrigin));
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }

  const response = NextResponse.redirect(new URL("/login?auth_error=invalid_link", appOrigin));
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
