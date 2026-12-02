export function toPublicObjectivePayload(question: {
  id: string;
  type: string;
  question: string;
  options?: string[];
  difficulty: string;
  subjectReference: string;
  topicReference?: string;
  sourceChunkIds: string[];
  pdfPages: number[];
  flaggedAmbiguous: boolean;
}) {
  return {
    id: question.id,
    type: question.type,
    question: question.question,
    options: question.options,
    difficulty: question.difficulty,
    subjectReference: question.subjectReference,
    topicReference: question.topicReference,
    sourceChunkIds: question.sourceChunkIds,
    pdfPages: question.pdfPages,
    flaggedAmbiguous: question.flaggedAmbiguous,
  };
}

export function toPublicEssayPayload(question: {
  id: string;
  prompt: string;
  difficulty: string;
  sourceChunkIds: string[];
  pdfPages: number[];
}) {
  return {
    id: question.id,
    prompt: question.prompt,
    difficulty: question.difficulty,
    sourceChunkIds: question.sourceChunkIds,
    pdfPages: question.pdfPages,
  };
}

export function containsProtectedQuestionFields(payload: unknown): boolean {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return true;
  const forbidden = ["correctAnswer", "acceptedAlternatives", "explanation", "expectedKeyConcepts", "criteria", "answerPayload", "answer_payload"];
  return forbidden.some((key) => key in payload);
}
