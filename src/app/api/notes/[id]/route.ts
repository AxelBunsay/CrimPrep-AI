import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

const privateHeaders = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: privateHeaders });
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Invalid note" }, { status: 400, headers: privateHeaders });
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Supabase unavailable" }, { status: 503, headers: privateHeaders });
  const { data: note, error: noteError } = await supabase.from("smart_notes").select("id").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (noteError) return NextResponse.json({ error: "Note unavailable" }, { status: 503, headers: privateHeaders });
  if (!note) return NextResponse.json({ error: "Note not found" }, { status: 404, headers: privateHeaders });

  const [{ data: pages, error: pagesError }, { data: revisions, error: revisionsError }, { data: jobs, error: jobsError }] = await Promise.all([
    supabase.from("smart_note_pages").select("id,page_order,storage_path,processed_storage_path,recognition_status,recognition_confidence,original_name,mime_type,file_size_bytes,sha256,quality_warning").eq("note_id", id).eq("owner_id", user.id).order("page_order"),
    supabase.from("smart_note_revisions").select("id,version,revision_type,text_snapshot,revision_note,created_at").eq("note_id", id).eq("owner_id", user.id).order("version", { ascending: false }),
    supabase.from("smart_note_processing_jobs").select("id,status,processor,mode,raw_result,uncertain_terms").eq("note_id", id).eq("owner_id", user.id).order("created_at", { ascending: false }).limit(10),
  ]);
  if (pagesError || revisionsError || jobsError) return NextResponse.json({ error: "Note unavailable" }, { status: 503, headers: privateHeaders });
  return NextResponse.json({ pages: pages ?? [], revisions: revisions ?? [], jobs: jobs ?? [] }, { headers: privateHeaders });
}
