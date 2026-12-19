import type { SupabaseClient } from "@supabase/supabase-js";

export type LearningLesson = {
  id: string;
  module_id: string;
  slug: string;
  title: string;
  introduction: string;
  learning_objectives: unknown;
  sections: unknown;
  key_terms: unknown;
  review_points: unknown;
  summary: string;
  knowledge_checks: unknown;
  source_version: number;
};

function idBatches(ids: string[]) {
  const batches: string[][] = [];
  for (let index = 0; index < ids.length; index += 24) batches.push(ids.slice(index, index + 24));
  return batches;
}

export async function loadLearningCatalog(supabase: SupabaseClient, ownerId: string) {
  const { data: blueprint } = await supabase
    .from("exam_blueprints")
    .select("id,version,title")
    .eq("blueprint_code", "PRC_LEC")
    .eq("status", "active")
    .maybeSingle();

  if (!blueprint) return { available: false, subjects: [], areas: [], modules: [], lessons: [], progress: [], bookmarks: [], ownerId };

  const { data: subjects } = await supabase
    .from("exam_blueprint_subjects")
    .select("id,subject_code,official_name,weight_percentage,sort_order")
    .eq("blueprint_id", blueprint.id)
    .order("sort_order");

  const subjectIds = (subjects ?? []).map((subject) => subject.id as string);
  const { data: areas } = await supabase
    .from("learning_coverage_areas")
    .select("id,blueprint_subject_id,slug,title,description,sort_order")
    .in("blueprint_subject_id", subjectIds)
    .order("sort_order");

  const areaIds = (areas ?? []).map((area) => area.id as string);
  const { data: modules } = await supabase
    .from("learning_modules")
    .select("id,coverage_area_id,slug,title,summary,sort_order,status")
    .in("coverage_area_id", areaIds)
    .eq("status", "published")
    .order("sort_order");

  const moduleIds = (modules ?? []).map((module) => module.id as string);
  const lessonResults = await Promise.all(idBatches(moduleIds).map((ids) => supabase
    .from("learning_lessons")
    .select("id,module_id,slug,title,introduction,learning_objectives,sections,key_terms,review_points,summary,knowledge_checks,source_version")
    .in("module_id", ids)
    .eq("status", "published")
    .eq("verification_status", "verified")));
  const lessons = lessonResults.flatMap((result) => result.data ?? []);

  const lessonIds = (lessons ?? []).map((lesson) => lesson.id as string);
  const [progressResults, bookmarkResults] = await Promise.all([
    Promise.all(idBatches(lessonIds).map((ids) => supabase.from("user_lesson_progress")
      .select("lesson_id,completed,last_position,progress_percent,updated_at").eq("owner_id", ownerId).in("lesson_id", ids))),
    Promise.all(idBatches(lessonIds).map((ids) => supabase.from("user_lesson_bookmarks")
      .select("lesson_id").eq("owner_id", ownerId).in("lesson_id", ids))),
  ]);

  return {
    available: true,
    subjects: subjects ?? [],
    areas: areas ?? [],
    modules: modules ?? [],
    lessons: (lessons ?? []) as LearningLesson[],
    progress: progressResults.flatMap((result) => result.data ?? []),
    bookmarks: bookmarkResults.flatMap((result) => result.data ?? []),
  };
}
