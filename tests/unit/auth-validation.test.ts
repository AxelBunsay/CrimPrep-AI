import { describe, expect, it } from "vitest";
import { loginSchema, passwordSchema, profileSchema, registerSchema, recoverySchema } from "../../src/lib/validation/auth";
import { getSupabaseConfig } from "../../src/lib/supabase/config";

describe("authentication validation", () => {
  it("accepts a strong password", () => {
    expect(passwordSchema.safeParse("StrongPass9!").success).toBe(true);
  });

  it("rejects weak passwords", () => {
    expect(passwordSchema.safeParse("weak").success).toBe(false);
  });

  it("requires matching registration passwords", () => {
    const result = registerSchema.safeParse({
      fullName: "Alex Reviewer",
      email: "alex@example.com",
      password: "StrongPass9!",
      confirmPassword: "DifferentPass9!",
    });
    expect(result.success).toBe(false);
  });

  it("normalizes and validates login input", () => {
    const result = loginSchema.safeParse({ email: "  REVIEWER@Example.com  ", password: "anything" });
    expect(result.success).toBe(true);
  });

  it("validates recovery email", () => {
    expect(recoverySchema.safeParse({ email: "reviewer@example.com" }).success).toBe(true);
  });

  it("reports missing Supabase configuration without throwing", () => {
    expect(getSupabaseConfig({})).toBeNull();
  });

  it("prefers the publishable key and supports the legacy anon key", () => {
    expect(getSupabaseConfig({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "publishable-value",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "legacy-value",
    })?.key).toBe("publishable-value");

    expect(getSupabaseConfig({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "legacy-value",
    })?.key).toBe("legacy-value");
  });

  it("rejects invalid profile fields", () => {
    expect(profileSchema.safeParse({ fullName: "", avatarUrl: "not-a-url" }).success).toBe(false);
  });
});
