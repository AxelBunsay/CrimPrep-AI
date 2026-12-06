import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Supabase unavailable" }, { status: 503 });

  const [{ data: pages }, { data: revisions }, { data: jobs }] = await Promise.all([
    supabase.from("smart_note_pages").select("id,page_order,storage_path,processed_storage_path,recognition_status,recognition_confidence,original_name,mime_type,file_size_bytes,sha256,quality_warning").eq("note_id", id).eq("owner_id", user.id).order("page_order"),
    supabase.from("smart_note_revisions").select("id,version,revision_type,text_snapshot,revision_note,created_at").eq("note_id", id).eq("owner_id", user.id).order("version", { ascending: false }),
    supabase.from("smart_note_processing_jobs").select("id,status,processor,mode,raw_result,uncertain_terms").eq("note_id", id).eq("owner_id", user.id).order("created_at", { ascending: false }).limit(10),
  ]);
  return NextResponse.json({ pages: pages ?? [], revisions: revisions ?? [], jobs: jobs ?? [] });
}
