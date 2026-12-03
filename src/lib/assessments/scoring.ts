export type ObjectiveQuestionType =
  | "multiple_choice"
  | "true_false"
  | "identification"
  | "multiple_response"
  | "conceptual"
  | "situational";

export type AssessmentAnswer = string | string[] | null;

export type ObjectiveAnswerKey = {
  correctAnswer: string;
  correctAnswers?: string[];
  acceptedAlternatives?: string[];
};

export type ObjectiveScore = {
  answered: boolean;
  isCorrect: boolean | null;
  earnedPoints: number;
  possiblePoints: 1;
};

export function normalizeAssessmentText(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");
}

function normalizedSet(values: readonly string[]): Set<string> {
  return new Set(values.map(normalizeAssessmentText).filter(Boolean));
}

function isSameSet(left: Set<string>, right: Set<string>): boolean {
  return left.size === right.size && [...left].every((value) => right.has(value));
}

export function scoreObjectiveResponse(
  questionType: ObjectiveQuestionType,
  response: AssessmentAnswer,
  answerKey: ObjectiveAnswerKey,
): ObjectiveScore {
  const possiblePoints = 1 as const;
  if (response === null) return { answered: false, isCorrect: null, earnedPoints: 0, possiblePoints };

  if (questionType === "multiple_response") {
    if (!Array.isArray(response)) return { answered: false, isCorrect: null, earnedPoints: 0, possiblePoints };
    if (response.some((value) => typeof value !== "string")) {
      return { answered: false, isCorrect: null, earnedPoints: 0, possiblePoints };
    }
    const submitted = normalizedSet(response);
    if (!submitted.size) return { answered: false, isCorrect: null, earnedPoints: 0, possiblePoints };
    const expected = normalizedSet(answerKey.correctAnswers ?? [answerKey.correctAnswer]);
    const isCorrect = expected.size > 0 && isSameSet(submitted, expected);
    return { answered: true, isCorrect, earnedPoints: isCorrect ? 1 : 0, possiblePoints };
  }

  if (typeof response !== "string") return { answered: false, isCorrect: null, earnedPoints: 0, possiblePoints };
  const submitted = normalizeAssessmentText(response);
  if (!submitted) return { answered: false, isCorrect: null, earnedPoints: 0, possiblePoints };

  const accepted = normalizedSet([answerKey.correctAnswer, ...(answerKey.acceptedAlternatives ?? [])]);
  const isCorrect = accepted.has(submitted);
  return { answered: true, isCorrect, earnedPoints: isCorrect ? 1 : 0, possiblePoints };
}