export type SelectableQuestion = {
  id: string;
  subjectId: string | null;
  coverageAreaId: string | null;
  competencyId: string | null;
  bloomLevelId: string | null;
  difficulty: string;
  questionType: string;
  sourceType: string;
};

export type QuestionSelectionFilter = {
  subjectIds?: string[];
  coverageAreaIds?: string[];
  competencyIds?: string[];
  bloomLevelIds?: string[];
  difficulties?: string[];
  questionTypes?: string[];
  sourceTypes?: string[];
  excludeIds?: string[];
  limit: number;
};

export function selectReviewQuestions<T extends SelectableQuestion>(
  questions: T[],
  filter: QuestionSelectionFilter,
): { selected: T[]; available: number; requested: number } {
  const filtered = questions.filter((question) => {
    if (filter.excludeIds?.includes(question.id)) return false;
    if (filter.subjectIds?.length && (!question.subjectId || !filter.subjectIds.includes(question.subjectId))) return false;
    if (filter.coverageAreaIds?.length && (!question.coverageAreaId || !filter.coverageAreaIds.includes(question.coverageAreaId))) return false;
    if (filter.competencyIds?.length && (!question.competencyId || !filter.competencyIds.includes(question.competencyId))) return false;
    if (filter.bloomLevelIds?.length && (!question.bloomLevelId || !filter.bloomLevelIds.includes(question.bloomLevelId))) return false;
    if (filter.difficulties?.length && !filter.difficulties.includes(question.difficulty)) return false;
    if (filter.questionTypes?.length && !filter.questionTypes.includes(question.questionType)) return false;
    if (filter.sourceTypes?.length && !filter.sourceTypes.includes(question.sourceType)) return false;
    return true;
  });
  const unique = [...new Map(filtered.map((question) => [question.id, question])).values()];
  return { selected: unique.slice(0, Math.max(0, filter.limit)), available: unique.length, requested: filter.limit };
}
