import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { AssessmentLauncher } from "@/components/review/assessment-launcher";

export default function GeneratedReviewPage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<main className="grid min-h-screen place-items-center bg-background"><p className="text-sm text-secondary">Loading review...</p></main>}><GeneratedReviewContent params={params} /></Suspense>;
}

async function GeneratedReviewContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");

  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const { data: session } = await supabase.from("review_sessions").select("id,title,status,format,difficulty,language,coverage_summary").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!session) redirect("/review");
  const { data: lessonSources } = await supabase.from("review_session_lesson_sources")
    .select("lesson_id,revision_id,source_snapshot")
    .eq("review_session_id", session.id)
    .eq("owner_id", user.id)
    .limit(1);
  const isLessonPractice = Boolean(lessonSources?.length);
    const { data: tosSession } = await supabase.from("review_sessions").select("review_mode,exam_blueprint_id").eq("id", id).eq("owner_id", user.id).maybeSingle();
    const isTosReview = tosSession?.review_mode === "prc_tos";

  const { data: jobs } = await supabase.from("ai_generation_jobs").select("id,status,error_message,provider,model,created_at,completed_at").eq("review_session_id", session.id).eq("owner_id", user.id).order("created_at", { ascending: false }).limit(1);
  const job = jobs?.[0];
    const questionResult = job
      ? isTosReview
        ? await supabase.from("generated_questions").select("id,question_type,question_payload,pdf_pages,ambiguous,blueprint_subject_id,competency_id").eq("job_id", job.id).eq("owner_id", user.id).order("created_at")
        : await supabase.from("generated_questions").select("id,question_type,question_payload,pdf_pages,ambiguous").eq("job_id", job.id).eq("owner_id", user.id).order("created_at")
      : { data: [] };
    const questions = questionResult.data ?? [];
    const { data: attempts } = await supabase.from("assessment_attempts")
      .select("id,mode_code,status,started_at,submitted_at")
      .eq("review_session_id", session.id).eq("owner_id", user.id)
      .order("started_at", { ascending: false }).limit(10);
    const blueprintSubjectIds = isTosReview
      ? [...new Set(questions.flatMap((question) => "blueprint_subject_id" in question && question.blueprint_subject_id ? [question.blueprint_subject_id] : []))]
      : [];
    const competencyIds = isTosReview
      ? [...new Set(questions.flatMap((question) => "competency_id" in question && question.competency_id ? [question.competency_id] : []))]
      : [];
    const { data: blueprintSubjects } = blueprintSubjectIds.length
      ? await supabase.from("exam_blueprint_subjects").select("id,official_name").in("id", blueprintSubjectIds)
      : { data: [] };
    const { data: competencies } = competencyIds.length
      ? await supabase.from("exam_competencies").select("id,title,verification_status").in("id", competencyIds).eq("verification_status", "verified")
      : { data: [] };
    const blueprintSubjectNames = new Map((blueprintSubjects ?? []).map((subject) => [subject.id, subject.official_name]));
    const verifiedCompetencyTitles = new Map((competencies ?? []).map((competency) => [competency.id, competency.title]));

  const fullName = profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";

  return (
    <AppShell fullName={fullName} email={user.email}>
      <main className="min-h-[calc(100vh-80px)] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-295">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Generated review</p>
          <h1 className="mt-2 text-3xl font-semibold text-primary">{session.title}</h1>
          <p className="mt-2 text-sm text-secondary">{session.coverage_summary} • {isLessonPractice ? "Pre-authored built-in lesson practice, not official examination content." : "AI-generated practice material, not official examination content."}</p>
          {isTosReview ? <p className="mt-3 inline-flex rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs font-medium text-warning">PRC TOS-aligned practice only · not actual PRC examination questions</p> : null}

          {job ? <section className="mt-6 rounded-lg border border-border bg-card p-5"><div className="flex items-center justify-between gap-3"><h2 className="text-base font-semibold text-primary">Generation status</h2><span className="text-xs font-semibold uppercase text-highlight">{job.status}</span></div>{job.error_message ? <p className="mt-3 text-sm text-error">{job.error_message}</p> : null}</section> : null}

          <AssessmentLauncher reviewSessionId={session.id} attempts={attempts ?? []} available={job?.status === "ready" && questions.length > 0} />

          {questions.length ? <section className="mt-6 grid gap-3">{questions.map((question, index) => {
            const payload = question.question_payload as Record<string, unknown>;
            const subjectId = "blueprint_subject_id" in question ? question.blueprint_subject_id : null;
            const competencyId = "competency_id" in question ? question.competency_id : null;
            return <article key={question.id} className="rounded-lg border border-border bg-card p-5"><div className="flex items-start justify-between gap-3"><p className="text-sm font-semibold text-primary">Question {index + 1}</p>{question.ambiguous ? <span className="text-xs text-warning">Flagged for review</span> : null}</div>{subjectId ? <p className="mt-2 text-xs font-medium text-highlight">{blueprintSubjectNames.get(subjectId) ?? "PRC subject area"}{competencyId && verifiedCompetencyTitles.has(competencyId) ? ` · ${verifiedCompetencyTitles.get(competencyId)}` : ""}</p> : null}<p className="mt-3 text-sm leading-6 text-primary">{String(payload.question ?? payload.prompt ?? "")}</p>{question.pdf_pages?.length ? <p className="mt-3 text-xs text-secondary">Source PDF pages: {question.pdf_pages.join(", ")}</p> : null}</article>;
          })}</section> : <p className="mt-6 rounded-lg border border-dashed border-border p-8 text-center text-sm text-secondary">No generated questions are ready.</p>}
        </div>
      </main>
    </AppShell>
  );
}
