import { Suspense } from "react";
import { connection } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createTrustedServerClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { createLessonDraftRevision, transitionLessonAcademicReview } from "@/app/actions/lesson-academic-review";

export default function LessonReviewPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; submitted?: string }> }) {
  return <Suspense fallback={<main className="p-6"><h1>Lesson Academic Review</h1><p role="status">Loading review queue…</p></main>}><LessonReviewContent searchParams={searchParams}/></Suspense>;
}

async function LessonReviewContent({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; submitted?: string }> }) {
  await connection();
  const user = await getAuthenticatedUser();
  const db = createTrustedServerClient();
  if (!user || !db) return <main className="p-6"><h1>Lesson Academic Review</h1><p role="alert">Authenticated workflow access is required.</p></main>;
  const { data: role } = await db.from("learning_content_reviewers").select("scope,synthetic_owner").eq("user_id", user.id).maybeSingle();
  if (!role) return <main className="p-6"><h1>Lesson Academic Review</h1><p role="alert">A workflow role is required. Assignment is restricted to an authorized administrator.</p></main>;
  const params = await searchParams;
  let query = db.from("learning_content_reviews").select("id,lesson_id,revision_id,content_sha256,author_id,state,state_version,assigned_reviewer,approved_by,submitted_at,decided_at,published_at").order("created_at", { ascending: false }).limit(100);
  query = role.synthetic_owner === null ? query.is("synthetic_owner", null) : query.eq("synthetic_owner", role.synthetic_owner);
  if (["author", "synthetic_author"].includes(role.scope)) query = query.eq("author_id", user.id);
  if (role.scope === "academic") query = query.eq("assigned_reviewer", user.id);
  if (role.scope === "publisher") query = query.or(`assigned_reviewer.eq.${user.id},and(state.eq.under_review,assigned_reviewer.is.null)`);
  const { data: reviews } = await query;
  const ids = (reviews ?? []).map((row) => row.revision_id);
  const [{ data: revisions }, { data: lessons }, { data: events }] = await Promise.all([
    ids.length ? db.from("lesson_revisions").select("id,version,content_snapshot,revision_status").in("id", ids) : Promise.resolve({ data: [] }),
    (reviews ?? []).length ? db.from("learning_lessons").select("id,title,source_version,module_id").in("id", (reviews ?? []).map((row) => row.lesson_id)) : Promise.resolve({ data: [] }),
    (reviews ?? []).length ? db.from("learning_content_review_events").select("review_id,actor_id,action,from_state,to_state,state_version,comment,occurred_at").in("review_id", (reviews ?? []).map((row) => row.id)).order("occurred_at", { ascending: true }) : Promise.resolve({ data: [] }),
  ]);
  const revisionMap = new Map((revisions ?? []).map((row) => [row.id, row]));
  const lessonMap = new Map((lessons ?? []).map((row) => [row.id, row]));
  const message = params.error ? `The workflow action failed (${params.error.replaceAll("_", " ")}). Refresh and verify the record state.` : params.saved ? "Review decision recorded." : params.submitted ? "Draft revision submitted for review." : "";
  return <AppShell fullName={user.user_metadata.full_name ?? "Academic reviewer"} email={user.email}>
    <main className="mx-auto grid max-w-5xl gap-5 p-5">
      <header><h1 className="text-2xl font-semibold">Lesson Academic Review</h1><p className="text-secondary">Review decisions apply to one immutable lesson revision and its recorded content hash. Structural validation is not academic approval.</p></header>
      {role.scope.startsWith("synthetic_") && <p role="status">Synthetic test workflow. Decisions here are not academic approval and cannot publish shared academic content.</p>}
      {message && <p role={params.error ? "alert" : "status"}>{message}</p>}
      {(role.scope === "author" || role.scope === "synthetic_author") && <form action={createLessonDraftRevision} className="grid gap-2 rounded border border-border p-4"><h2 className="font-semibold">Create a new lesson revision</h2><label>Existing lesson ID<input name="lessonId" required pattern="[0-9a-fA-F-]{36}" className="ml-2 rounded border bg-background p-2"/></label><label>Revision note<input name="note" maxLength={1000} className="ml-2 rounded border bg-background p-2"/></label><label>Immutable draft snapshot (JSON)<textarea name="snapshot" required minLength={2} className="block min-h-48 w-full rounded border bg-background p-3 font-mono text-xs" placeholder='{"title":"Draft title","learning_objectives":["Objective"],"knowledge_checks":[]}'/></label><button className="w-fit rounded border px-3 py-2">Create draft revision</button></form>}
      {reviews?.length ? reviews.map((review) => {
        const revision = revisionMap.get(review.revision_id); const lesson = lessonMap.get(review.lesson_id);
        const snapshot = revision?.content_snapshot as Record<string, unknown> | undefined;
        const history = (events ?? []).filter((event) => event.review_id === review.id);
        return <article key={review.id} className="grid gap-3 rounded-lg border border-border bg-card p-4">
          <div><h2 className="text-lg font-semibold">{lesson?.title ?? "Lesson unavailable"}</h2><p>Revision {revision?.version ?? "?"} · {review.state.replaceAll("_", " ")} · state version {review.state_version}</p><p className="break-all text-xs text-secondary">SHA-256 {review.content_sha256}</p></div>
          {snapshot && <section className="grid gap-2"><h3 className="font-semibold">{String(snapshot.title ?? lesson?.title)}</h3><p>{String(snapshot.introduction ?? "")}</p><ul>{(Array.isArray(snapshot.learning_objectives) ? snapshot.learning_objectives : []).map((objective, i) => <li key={i}>{String(objective)}</li>)}</ul><pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{JSON.stringify(snapshot.knowledge_checks ?? [], null, 2)}</pre></section>}
          <form action={transitionLessonAcademicReview} className="grid gap-2"><input type="hidden" name="id" value={review.id}/><input type="hidden" name="expected" value={review.state_version}/>
            {role.scope === "author" || role.scope === "synthetic_author" ? review.state === "draft" && <button name="action" value="submit" className="w-fit rounded border px-3 py-2">Submit draft for independent review</button> : null}
            {(role.scope === "publisher" || role.scope === "synthetic_publisher") && <><label>Assigned reviewer user ID<input className="ml-2 rounded border bg-background p-2" name="reviewer" type="text" pattern="[0-9a-fA-F-]{36}"/></label>{review.state === "under_review" && <button name="action" value="assign" className="w-fit rounded border px-3 py-2">Assign reviewer</button>}{review.state === "approved" && <button name="action" value="publish" className="w-fit rounded border bg-accent px-3 py-2">Publish approved revision</button>}</>}
            {(role.scope === "academic" || role.scope === "synthetic_reviewer") && review.state === "under_review" && review.assigned_reviewer === user.id && <><label>Decision rationale / feedback<textarea name="note" required minLength={10} maxLength={4000} className="block w-full rounded border bg-background p-3"/></label><div className="flex flex-wrap gap-2"><button name="action" value="approve" className="rounded border px-3 py-2">Approve revision</button><button name="action" value="reject" className="rounded border border-red-500 px-3 py-2">Reject</button><button name="action" value="request_revision" className="rounded border px-3 py-2">Request revision</button></div></>}
            {role.scope === "author" || role.scope === "synthetic_author" ? review.state === "rejected" || review.state === "revision_requested" ? <p>Reviewer feedback is shown below. Create a new immutable revision to resubmit; prior review history is retained.</p> : null : null}
          </form>
          <section><h3 className="font-semibold">Decision history</h3>{history.map((event) => <p key={`${event.review_id}-${event.state_version}`}>{event.occurred_at}: {event.action.replaceAll("_", " ")} — {event.comment || "No comment"}</p>)}</section>
        </article>;
      }) : <p>No assigned lesson reviews.</p>}
    </main>
  </AppShell>;
}
