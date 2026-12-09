import { z } from "zod";

export const subjectSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional().or(z.literal("")),
});

export const topicSchema = z.object({
  subjectId: z.string().uuid(),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().or(z.literal("")),
});

export const materialSchema = z.object({
  subjectId: z.string().uuid(),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  personalNotes: z.string().trim().max(10000).optional().or(z.literal("")),
  materialType: z.enum(["pdf", "text"]),
});

export const sectionSchema = z.object({
  materialId: z.string().uuid(),
  title: z.string().trim().min(2).max(120),
  topicId: z.string().uuid().optional().or(z.literal("")),
  pdfPageStart: z.coerce.number().int().min(1).optional(),
  pdfPageEnd: z.coerce.number().int().min(1).optional(),
}).refine((value) => !value.pdfPageStart || !value.pdfPageEnd || value.pdfPageStart <= value.pdfPageEnd, {
  path: ["pdfPageEnd"],
  message: "End page must be greater than or equal to start page.",
});

export const reviewSchema = z.object({
  title: z.string().trim().min(2).max(120),
  reviewMode: z.enum(["custom", "prc_tos"]).default("custom"),
  reviewStrategy: z.enum(["quick_quiz","subject_review","competency_review","cognitive_review","mistake_review","flashcard_review","mixed_review","timed_practice"]).default("mixed_review"),
  quickQuizCount: z.coerce.number().int().refine((value)=>[5,10,15,20].includes(value)).optional(),
  examBlueprintId: z.string().uuid().optional(),
  tosSubjectIds: z.array(z.string().uuid()).optional(),
  tosCompetencyIds: z.array(z.string().uuid()).optional(),
  format: z.enum(["quiz", "essay", "mixed"]),
  objectiveTypes: z.array(z.enum(["multiple_choice", "true_false", "identification", "multiple_response", "conceptual", "situational"])).max(6),
  objectiveCount: z.coerce.number().int().min(0).max(200),
  essayCount: z.coerce.number().int().min(0).max(50),
  difficulty: z.enum(["easy", "intermediate", "hard", "mixed"]),
  timed: z.boolean(),
  timeLimitMinutes: z.coerce.number().int().min(1).max(360).optional(),
  language: z.enum(["english", "filipino", "taglish"]),
  personalNotes: z.string().trim().max(5000).optional().or(z.literal("")),
  subjectIds: z.array(z.string().uuid()),
  materialIds: z.array(z.string().uuid()).optional(),
  sectionIds: z.array(z.string().uuid()).optional(),
  topicIds: z.array(z.string().uuid()).optional(),
  builtInLessonIds: z.array(z.string().uuid()).optional(),
  builtInCoverageIds: z.array(z.string().uuid()).optional(),
  builtInModuleIds: z.array(z.string().uuid()).optional(),
  smartNoteIds: z.array(z.string().uuid()).optional(),
  bloomLevelIds: z.array(z.string().uuid()).optional(),
  pdfPageStart: z.coerce.number().int().min(1).optional(),
  pdfPageEnd: z.coerce.number().int().min(1).optional(),
}).superRefine((value, ctx) => {
  if (value.reviewMode === "custom" && value.subjectIds.length === 0
    && !value.builtInLessonIds?.length && !value.builtInCoverageIds?.length && !value.builtInModuleIds?.length && !value.smartNoteIds?.length) {
    ctx.addIssue({ code: "custom", path: ["subjectIds"], message: "Select at least one owned subject or built-in lesson." });
  }
  if (value.reviewMode === "prc_tos" && (!value.examBlueprintId || !value.tosSubjectIds?.length)) {
    ctx.addIssue({ code: "custom", path: ["tosSubjectIds"], message: "Select a published blueprint and at least one official subject area." });
  }
  if (value.reviewMode === "custom" && (value.examBlueprintId || value.tosSubjectIds?.length)) {
    ctx.addIssue({ code: "custom", path: ["reviewMode"], message: "TOS coverage fields require PRC TOS Review mode." });
  }
  if (value.format !== "essay" && value.objectiveCount < 1) ctx.addIssue({ code: "custom", path: ["objectiveCount"], message: "Quiz formats require at least one objective question." });
  if (value.format !== "quiz" && value.essayCount < 1) ctx.addIssue({ code: "custom", path: ["essayCount"], message: "Essay formats require at least one essay question." });
  if (value.format !== "essay" && value.objectiveTypes.length === 0) ctx.addIssue({ code: "custom", path: ["objectiveTypes"], message: "Select at least one objective question type." });
  if (value.pdfPageStart && value.pdfPageEnd && value.pdfPageStart > value.pdfPageEnd) ctx.addIssue({ code: "custom", path: ["pdfPageEnd"], message: "PDF end page must be greater than or equal to start page." });
  if (value.timed && !value.timeLimitMinutes) ctx.addIssue({ code: "custom", path: ["timeLimitMinutes"], message: "Timed reviews require a time limit." });
});

export function parseReviewFormData(formData: FormData) {
  const format = String(formData.get("format") ?? "");
  return reviewSchema.safeParse({
    title: formData.get("title"),
    reviewMode: formData.get("reviewMode") || "custom",
    reviewStrategy: formData.get("reviewStrategy") || "mixed_review",
    quickQuizCount: formData.get("quickQuizCount") || undefined,
    examBlueprintId: formData.get("examBlueprintId") || undefined,
    tosSubjectIds: formData.getAll("tosSubjectId").map(String).filter(Boolean),
    tosCompetencyIds: formData.getAll("tosCompetencyId").map(String).filter(Boolean),
    format,
    objectiveTypes: format === "essay" ? [] : formData.getAll("objectiveType"),
    objectiveCount: format === "essay" ? 0 : formData.get("objectiveCount") ?? 0,
    essayCount: format === "quiz" ? 0 : formData.get("essayCount") ?? 0,
    difficulty: formData.get("difficulty"),
    timed: formData.get("timed") === "on",
    timeLimitMinutes: formData.get("timeLimitMinutes") || undefined,
    language: formData.get("language"),
    personalNotes: formData.get("personalNotes") ?? undefined,
    subjectIds: formData.getAll("subjectId").map(String).filter(Boolean),
    materialIds: formData.getAll("materialId").map(String).filter(Boolean),
    sectionIds: formData.getAll("sectionId").map(String).filter(Boolean),
    topicIds: formData.getAll("topicId").map(String).filter(Boolean),
    builtInLessonIds: formData.getAll("builtInLessonId").map(String).filter(Boolean),
    builtInCoverageIds: formData.getAll("builtInCoverageId").map(String).filter(Boolean),
    builtInModuleIds: formData.getAll("builtInModuleId").map(String).filter(Boolean),
    smartNoteIds: formData.getAll("smartNoteId").map(String).filter(Boolean),
    bloomLevelIds: formData.getAll("bloomLevelId").map(String).filter(Boolean),
    pdfPageStart: formData.get("pdfPageStart") || undefined,
    pdfPageEnd: formData.get("pdfPageEnd") || undefined,
  });
}
