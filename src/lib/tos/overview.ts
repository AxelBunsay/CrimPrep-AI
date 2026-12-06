import type { SupabaseClient } from "@supabase/supabase-js";

export type TosSubjectSummary = {
  id: string;
  code: string;
  name: string;
  weightPercentage: number;
  sortOrder: number;
  mappedMaterialCount: number;
  availableMaterialCount: number;
  mappedCompetencyCount: number;
  practiceQuestionCount: number;
};

export type TosMaterial = {
  id: string;
  title: string;
  processingStatus: string;
};

export type TosMaterialMapping = {
  id: string;
  materialId: string;
  blueprintSubjectId: string;
  competencyId: string | null;
};

export type TosCompetency = {
  id: string;
  blueprintSubjectId: string;
  code: string;
  title: string;
  description: string | null;
  coverageAreaId: string | null;
  verificationStatus: "verified" | "unverified";
  competencyType: "verified_official" | "application_defined" | "suggested" | "unmapped";
  evidenceStrength: "insufficient" | "application_mapping" | "verified_source" | "expert_verified";
  sortOrder: number;
};

export type TosCoverageArea = {
  id: string;
  blueprintSubjectId: string;
  slug: string;
  title: string;
};

export type TosCompetencyPerformance = {
  competencyId: string;
  attempted: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  accuracy: number | null;
  status: "insufficient" | "weak" | "developing" | "proficient";
};

export type TosSourceReference = {
  code: string;
  title: string;
  url: string | null;
  publishedOn: string | null;
  verificationStatus: "verified" | "linked_unverified" | "unverified";
};

export type TosOverview = {
  available: boolean;
  message: string | null;
  blueprint: { id: string; code: string; version: number; title: string } | null;
  subjects: TosSubjectSummary[];
  materials: TosMaterial[];
  mappings: TosMaterialMapping[];
  competencies: TosCompetency[];
  sourceReferences: TosSourceReference[];
  unmappedMaterialCount: number;
  coverageAreas: TosCoverageArea[];
  competencyLessonMappings: Array<{ competencyId: string; lessonId: string; revisionId: string | null; mappingStatus: string }>;
  competencyPerformance: TosCompetencyPerformance[];
};

const unavailable: TosOverview = {
  available: false,
  message: "The PRC TOS reference migration is not available in this database yet.",
  blueprint: null,
  subjects: [],
  materials: [],
  mappings: [],
  competencies: [],
  sourceReferences: [],
  unmappedMaterialCount: 0,
  coverageAreas: [],
  competencyLessonMappings: [],
  competencyPerformance: [],
};

export async function loadTosOverview(supabase: SupabaseClient, ownerId: string): Promise<TosOverview> {
  const { data: blueprint, error: blueprintError } = await supabase
    .from("exam_blueprints")
    .select("id,blueprint_code,version,title")
    .eq("blueprint_code", "PRC_LEC")
    .eq("status", "active")
    .maybeSingle();
  if (blueprintError || !blueprint) return unavailable;

  const { data: subjectRows, error: subjectError } = await supabase
    .from("exam_blueprint_subjects")
    .select("id,subject_code,official_name,weight_percentage,sort_order")
    .eq("blueprint_id", blueprint.id)
    .order("sort_order");
  if (subjectError || !subjectRows?.length) return unavailable;
  const subjectIds = subjectRows.map((subject) => subject.id as string);

  const { data: materials, error: materialsError } = await supabase
    .from("materials")
    .select("id,title,processing_status")
    .eq("owner_id", ownerId)
    .order("title");
  const { data: mappingRows, error: mappingError } = await supabase
    .from("user_material_tos_mappings")
    .select("id,material_id,blueprint_subject_id,competency_id")
    .eq("owner_id", ownerId)
    .eq("blueprint_id", blueprint.id);
  const { data: competencyRows, error: competencyError } = await supabase
    .from("exam_competencies")
    .select("id,blueprint_subject_id,coverage_area_id,competency_code,title,description,verification_status,competency_type,evidence_strength,sort_order")
    .in("blueprint_subject_id", subjectIds)
    .order("sort_order");
  if (materialsError || mappingError || competencyError) return unavailable;

  const { data: coverageRows, error: coverageError } = await supabase
    .from("learning_coverage_areas")
    .select("id,blueprint_subject_id,slug,title")
    .in("blueprint_subject_id", subjectIds)
    .order("sort_order");
  if (coverageError) return unavailable;

  const { data: sourceLinks, error: sourceLinkError } = await supabase
    .from("exam_blueprint_source_references")
    .select("source_reference_id")
    .eq("blueprint_id", blueprint.id);
  const sourceIds = (sourceLinks ?? []).map((link) => link.source_reference_id as string);
  const sourceResult = sourceIds.length
    ? await supabase.from("exam_source_references")
      .select("reference_code,title,source_url,published_on,verification_status")
      .in("id", sourceIds)
    : { data: [], error: null };
  if (sourceLinkError || sourceResult.error) return unavailable;

  const readyMaterialIds = (materials ?? [])
    .filter((material) => material.processing_status === "ready")
    .map((material) => material.id as string);
  const { data: sourceChunks, error: sourceChunkError } = readyMaterialIds.length
    ? await supabase.from("material_chunks").select("material_id")
      .eq("owner_id", ownerId).in("material_id", readyMaterialIds)
    : { data: [], error: null };
  if (sourceChunkError) return unavailable;
  const sourceBackedMaterialIds = new Set((sourceChunks ?? []).map((chunk) => chunk.material_id as string));

  const { data: sessions, error: sessionsError } = await supabase
    .from("review_sessions")
    .select("id")
    .eq("owner_id", ownerId)
    .eq("review_mode", "prc_tos")
    .eq("exam_blueprint_id", blueprint.id);
  const sessionIds = (sessions ?? []).map((session) => session.id as string);
  const questionResult = sessionIds.length
    ? await supabase.from("generated_questions")
      .select("blueprint_subject_id")
      .eq("owner_id", ownerId)
      .in("review_session_id", sessionIds)
    : { data: [], error: null };
  if (sessionsError || questionResult.error) return unavailable;

  const competencyIds = (competencyRows ?? []).map((competency) => competency.id as string);
  const lessonMappingResult = competencyIds.length
    ? await supabase.from("competency_lesson_mappings")
      .select("competency_id,lesson_id,revision_id,mapping_status")
      .in("competency_id", competencyIds)
    : { data: [], error: null };
  const evidenceResult = await supabase
    .from("competency_attempt_evidence")
    .select("competency_id,attempted,correct,answered")
    .eq("owner_id", ownerId);
  if (lessonMappingResult.error || evidenceResult.error) return unavailable;

  const materialRows = (materials ?? []).map((material) => ({
    id: material.id as string,
    title: material.title as string,
    processingStatus: material.processing_status as string,
  }));
  const mappingList = (mappingRows ?? []).map((mapping) => ({
    id: mapping.id as string,
    materialId: mapping.material_id as string,
    blueprintSubjectId: mapping.blueprint_subject_id as string,
    competencyId: mapping.competency_id as string | null,
  }));
  const materialById = new Map(materialRows.map((material) => [material.id, material]));
  const subjectSummary = subjectRows.map((subject) => {
    const subjectMappings = mappingList.filter((mapping) => mapping.blueprintSubjectId === subject.id);
    const readyMaterials = new Set(subjectMappings
      .filter((mapping) => materialById.get(mapping.materialId)?.processingStatus === "ready" && sourceBackedMaterialIds.has(mapping.materialId))
      .map((mapping) => mapping.materialId));
    return {
      id: subject.id as string,
      code: subject.subject_code as string,
      name: subject.official_name as string,
      weightPercentage: Number(subject.weight_percentage),
      sortOrder: Number(subject.sort_order),
      mappedMaterialCount: new Set(subjectMappings.map((mapping) => mapping.materialId)).size,
      availableMaterialCount: readyMaterials.size,
      mappedCompetencyCount: new Set(subjectMappings.flatMap((mapping) => mapping.competencyId ? [mapping.competencyId] : [])).size,
      practiceQuestionCount: (questionResult.data ?? []).filter((question) => question.blueprint_subject_id === subject.id).length,
    };
  });
  const mappedMaterialIds = new Set(mappingList.map((mapping) => mapping.materialId));

  return {
    available: true,
    message: null,
    blueprint: {
      id: blueprint.id as string,
      code: blueprint.blueprint_code as string,
      version: Number(blueprint.version),
      title: blueprint.title as string,
    },
    subjects: subjectSummary,
    materials: materialRows,
    mappings: mappingList,
    competencies: (competencyRows ?? []).map((competency) => ({
      id: competency.id as string,
      blueprintSubjectId: competency.blueprint_subject_id as string,
      coverageAreaId: competency.coverage_area_id as string | null,
      code: competency.competency_code as string,
      title: competency.title as string,
      description: competency.description as string | null,
      verificationStatus: competency.verification_status as "verified" | "unverified",
      competencyType: competency.competency_type as TosCompetency["competencyType"],
      evidenceStrength: competency.evidence_strength as TosCompetency["evidenceStrength"],
      sortOrder: Number(competency.sort_order),
    })),
    sourceReferences: (sourceResult.data ?? []).map((reference) => ({
      code: reference.reference_code as string,
      title: reference.title as string,
      url: reference.source_url as string | null,
      publishedOn: reference.published_on as string | null,
      verificationStatus: reference.verification_status as TosSourceReference["verificationStatus"],
    })),
    unmappedMaterialCount: materialRows.filter((material) => !mappedMaterialIds.has(material.id)).length,
    coverageAreas: (coverageRows ?? []).map((area) => ({
      id: area.id as string,
      blueprintSubjectId: area.blueprint_subject_id as string,
      slug: area.slug as string,
      title: area.title as string,
    })),
    competencyLessonMappings: (lessonMappingResult.data ?? []).map((mapping) => ({
      competencyId: mapping.competency_id as string,
      lessonId: mapping.lesson_id as string,
      revisionId: mapping.revision_id as string | null,
      mappingStatus: mapping.mapping_status as string,
    })),
    competencyPerformance: competencyIds.map((competencyId) => {
      const evidence = (evidenceResult.data ?? []).filter((row) => row.competency_id === competencyId);
      const attempted = evidence.filter((row) => row.attempted).length;
      const correct = evidence.filter((row) => row.correct === true).length;
      const incorrect = evidence.filter((row) => row.correct === false).length;
      const unanswered = evidence.filter((row) => row.answered === false).length;
      const accuracy = attempted ? Math.round((correct / attempted) * 100) : null;
      const status: TosCompetencyPerformance["status"] = attempted < 5
        ? "insufficient"
        : accuracy !== null && accuracy < 50
          ? "weak"
          : accuracy !== null && accuracy < 75
            ? "developing"
            : "proficient";
      return { competencyId, attempted, correct, incorrect, unanswered, accuracy, status };
    }),
  };
}