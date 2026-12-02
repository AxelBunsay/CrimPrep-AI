import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const otpType = request.nextUrl.searchParams.get("type");
  const requestedNext = request.nextUrl.searchParams.get("next") ?? "/dashboard";
  const next = requestedNext === "/update-password" ? "/update-password" : "/dashboard";

  const supabase = code || tokenHash ? await createClient() : null;
  if (supabase) {
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(new URL(next, request.url));
      }
    }

    if (tokenHash && otpType) {
      const supportedTypes = ["signup", "invite", "magiclink", "recovery", "email_change", "email"] as const;
      if (supportedTypes.includes(otpType as (typeof supportedTypes)[number])) {
        const { error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: otpType as (typeof supportedTypes)[number],
        });
        if (!error) {
          return NextResponse.redirect(new URL(next, request.url));
        }
      }
    }
  } else if (code || tokenHash) {
    return NextResponse.redirect(new URL("/login?auth_error=configuration", request.url));
  }

  return NextResponse.redirect(new URL("/login?auth_error=invalid_link", request.url));
}
