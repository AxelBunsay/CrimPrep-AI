export type LessonEligibility = {
  lessonId: string;
  moduleId: string;
  status: string;
  verificationStatus: string;
  moduleStatus: string;
  sourceVersion: number;
};

export type RevisionEligibility = {
  id: string;
  lessonId: string;
  version: number;
  revisionStatus: string;
};

export function isEligibleLessonRevision(
  lesson: LessonEligibility,
  revision: RevisionEligibility | undefined,
): revision is RevisionEligibility {
  return Boolean(
    lesson.status === "published" &&
      lesson.verificationStatus === "verified" &&
      lesson.moduleStatus === "published" &&
      revision &&
      revision.lessonId === lesson.lessonId &&
      revision.version === lesson.sourceVersion &&
      revision.revisionStatus === "published",
  );
}

export function resolveEligibleLessonSources(
  lessons: LessonEligibility[],
  revisions: RevisionEligibility[],
  requiredLessonIds: string[],
): Array<{ lesson: LessonEligibility; revision: RevisionEligibility }> | null {
  const byLesson = new Map(lessons.map((lesson) => [lesson.lessonId, lesson]));
  const revisionById = new Map(revisions.map((revision) => [revision.id, revision]));
  const eligible = new Map<string, { lesson: LessonEligibility; revision: RevisionEligibility }>();

  for (const lesson of lessons) {
    const revision = revisions.find(
      (candidate) => candidate.lessonId === lesson.lessonId && candidate.version === lesson.sourceVersion,
    );
    if (isEligibleLessonRevision(lesson, revision)) eligible.set(lesson.lessonId, { lesson, revision });
  }

  if (requiredLessonIds.some((id) => !byLesson.has(id) || !eligible.has(id))) return null;
  return [...eligible.values()].filter(({ revision }) => revisionById.has(revision.id));
}

export function canApproveQuestion(authorId: string | null, reviewerId: string): boolean {
  return Boolean(authorId && authorId !== reviewerId);
}
