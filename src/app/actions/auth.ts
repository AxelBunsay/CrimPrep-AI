"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { loginSchema, passwordSchema, profileSchema, recoverySchema, registerSchema } from "@/lib/validation/auth";

export type AuthActionState = { error?: string; fieldErrors?: Record<string, string[]> } | undefined;

const CONFIGURATION_ERROR = "Authentication is unavailable because Supabase configuration is incomplete. Contact the administrator or try again later.";

export async function register(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = registerSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };

  const supabase = await createClient();
  if (!supabase) return { error: CONFIGURATION_ERROR };
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000";
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${siteUrl}/auth/callback?next=/dashboard`,
    },
  });
  if (error) return { error: "Could not create an account. Check the information and try again." };
  if (!data.session) redirect("/login?registered=verify-email");
  redirect("/dashboard");
}

export async function login(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };

  const supabase = await createClient();
  if (!supabase) return { error: CONFIGURATION_ERROR };
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Invalid email or password." };
  redirect("/dashboard");
}

export async function requestPasswordReset(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = recoverySchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };

  const supabase = await createClient();
  if (!supabase) return { error: CONFIGURATION_ERROR };
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000";
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteUrl}/auth/callback?next=/update-password`,
  });
  if (error) return { error: "Could not send a recovery email. Try again later." };
  return { error: "If an account exists for that email, a recovery link has been sent." };
}

export async function updatePassword(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const password = passwordSchema.safeParse(formData.get("password"));
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  if (!password.success) return { fieldErrors: { password: password.error.issues.map((issue) => issue.message) } };
  if (password.data !== confirmPassword) return { fieldErrors: { confirmPassword: ["Passwords do not match."] } };

  const user = await getAuthenticatedUser();
  if (!user) return { error: "Your recovery session has expired. Request a new reset link." };

  const supabase = await createClient();
  if (!supabase) return { error: CONFIGURATION_ERROR };
  const { error } = await supabase.auth.updateUser({ password: password.data });
  if (error) return { error: "Could not update your password. Check the requirements and try again." };
  redirect("/dashboard");
}

export async function updateProfile(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = profileSchema.safeParse({
    fullName: formData.get("fullName"),
    avatarUrl: formData.get("avatarUrl") || "",
  });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };

  const user = await getAuthenticatedUser();
  if (!user) return { error: "Your session has expired. Sign in again." };

  const supabase = await createClient();
  if (!supabase) return { error: CONFIGURATION_ERROR };
  const { error } = await supabase.from("profiles").update({
    full_name: parsed.data.fullName,
    avatar_url: parsed.data.avatarUrl || null,
  }).eq("id", user.id);
  if (error) return { error: "Could not update your profile." };

  revalidatePath("/dashboard");
  return { error: "Profile updated successfully." };
}

export async function logout() {
  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");
  await supabase.auth.signOut();
  redirect("/login");
}
