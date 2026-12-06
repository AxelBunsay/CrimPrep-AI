import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { LessonReader } from "@/components/learning/lesson-reader";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { loadLearningCatalog } from "@/lib/learning/catalog";

export default function LessonPage({ params }: { params: Promise<{ subjectCode: string; coverageSlug: string; lessonSlug: string }> }) {
  return <Suspense fallback={<main className="grid min-h-[calc(100vh-80px)] place-items-center"><p className="text-sm text-secondary">Loading lesson...</p></main>}><LessonContent params={params} /></Suspense>;
}

async function LessonContent({ params }: { params: Promise<{ subjectCode: string; coverageSlug: string; lessonSlug: string }> }) {
  await connection();
  const route = await params;
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const catalog = await loadLearningCatalog(supabase, user.id);
  const subject = catalog.subjects.find((row) => row.subject_code === route.subjectCode);
  if (!subject) redirect("/subjects");
  const area = catalog.areas.find((row) => row.blueprint_subject_id === subject.id && row.slug === route.coverageSlug);
  if (!area) redirect(`/library/${route.subjectCode}`);
  const modules = catalog.modules.filter((module) => module.coverage_area_id === area.id).sort((a, b) => a.sort_order - b.sort_order);
  const moduleIds = new Set(modules.map((module) => module.id));
  const lessons = catalog.lessons.filter((lesson) => moduleIds.has(lesson.module_id));
  const lessonIndex = lessons.findIndex((lesson) => lesson.slug === route.lessonSlug);
  if (lessonIndex < 0) redirect(`/library/${route.subjectCode}/${route.coverageSlug}`);
  const lesson = lessons[lessonIndex];

  const [referenceResult, bookmarkResult, noteResult, objectiveMappings, knowledgeMappings, pqfMappings] = await Promise.all([
    supabase.from("lesson_references").select("citation_label,academic_references(reference_code,title,source_url)").eq("lesson_id", lesson.id),
    supabase.from("user_lesson_bookmarks").select("lesson_id").eq("owner_id", user.id).eq("lesson_id", lesson.id).maybeSingle(),
    supabase.from("user_lesson_notes").select("note_text").eq("owner_id", user.id).eq("lesson_id", lesson.id).maybeSingle(),
    supabase.from("lesson_cognitive_mappings").select("objective_index,objective_text,classification_status,rationale,cognitive_level_id,bloom_cognitive_levels(level_code,level_name)").eq("lesson_id", lesson.id).order("objective_index"),
    supabase.from("lesson_knowledge_check_mappings").select("check_index,prompt,question_type,classification_status,rationale,cognitive_level_id,bloom_cognitive_levels(level_code,level_name)").eq("lesson_id", lesson.id).order("check_index"),
    supabase.from("competency_pqf_mappings").select("mapping_status,evidence_basis,pqf_domains(domain_code,domain_name,pqf_level,verification_status)").in("competency_id", (await supabase.from("exam_competencies").select("id").eq("coverage_area_id", area.id)).data?.map((row) => row.id) ?? []),
  ]);
  const references = (referenceResult.data ?? []).flatMap((row) => {
    const reference = row.academic_references as unknown as { reference_code: string; title: string; source_url: string | null } | null;
    return reference ? [{ ...reference, citation_label: row.citation_label as string }] : [];
  });
  const fullName = profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";
  const previous = lessons[lessonIndex - 1];
  const next = lessons[lessonIndex + 1];

  return (
    <AppShell fullName={fullName} email={user.email}>
      <LessonReader
        lesson={lesson}
        references={references}
        subjectCode={route.subjectCode}
        coverageSlug={route.coverageSlug}
        previousHref={previous ? `/library/${route.subjectCode}/${route.coverageSlug}/${previous.slug}` : undefined}
        nextHref={next ? `/library/${route.subjectCode}/${route.coverageSlug}/${next.slug}` : undefined}
        initiallyBookmarked={Boolean(bookmarkResult.data)}
        initialNote={noteResult.data?.note_text ?? ""}
        objectiveCognitiveMappings={(objectiveMappings.data ?? []).map((row) => {
          const level = row.bloom_cognitive_levels as unknown as { level_code: string; level_name: string } | null;
          return { objectiveIndex: row.objective_index as number, objectiveText: row.objective_text as string, status: row.classification_status as string, levelCode: level?.level_code ?? null, levelName: level?.level_name ?? null, rationale: row.rationale as string };
        })}
        knowledgeCheckMappings={(knowledgeMappings.data ?? []).map((row) => {
          const level = row.bloom_cognitive_levels as unknown as { level_code: string; level_name: string } | null;
          return { checkIndex: row.check_index as number, prompt: row.prompt as string, questionType: row.question_type as string, status: row.classification_status as string, levelCode: level?.level_code ?? null, levelName: level?.level_name ?? null, rationale: row.rationale as string };
        })}
        pqfMappings={(pqfMappings.data ?? []).flatMap((row) => {
          const domain = row.pqf_domains as unknown as { domain_code: string; domain_name: string; pqf_level: number; verification_status: string } | null;
          return domain ? [{ domainCode: domain.domain_code, domainName: domain.domain_name, pqfLevel: domain.pqf_level, status: row.mapping_status as string, evidenceBasis: row.evidence_basis as string, verificationStatus: domain.verification_status }] : [];
        })}
      />
    </AppShell>
  );
}
