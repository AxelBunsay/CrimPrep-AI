import "server-only";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient, createTrustedServerClient } from "@/lib/supabase/server";
export async function getQualityContext() {
  const user = await getAuthenticatedUser();
  const client = await createClient();
  if (!user || !client) return null;
  const { data: reviewer } = await client.from("question_quality_reviewers").select("scope").eq("user_id",user.id).maybeSingle();
  if (!reviewer) return null;
  const trusted = createTrustedServerClient();
  return trusted ? { user, client, trusted, scope: reviewer.scope as "academic" | "synthetic" } : null;
}
