export type Difficulty = "easy" | "intermediate" | "hard";
export type MasteryEvidence = {
  attempted: number;
  correct: number;
  recentCorrect: number;
  recentAttempts: number;
  repeatedMistakes: number;
  reviewCount: number;
  averageDifficulty: number;
  declining: boolean;
};

export type MasteryResult = {
  status: "insufficient" | "low" | "developing" | "proficient";
  score: number | null;
  explanation: string;
};

export type SpacedReview = {
  intervalDays: number;
  dueAt: string;
};

export type StudyPlanInput = {
  timezone: string;
  targetDate: string | null;
  dailyMinutes: number;
  preferredWeekdays: number[];
  prioritySubjectIds: string[];
  reviewLengthMinutes: number;
  weakSubjects: string[];
  overdueCount: number;
};

export type StudyPlanDay = {
  date: string;
  minutes: number;
  focus: string;
  subjects: string[];
};

export const MASTERY_MINIMUM_ATTEMPTS = 5;
export const SPACED_INTERVAL_DAYS = [1, 3, 7, 14, 30] as const;

export function estimateMastery(evidence: MasteryEvidence): MasteryResult {
  if (evidence.attempted < MASTERY_MINIMUM_ATTEMPTS) {
    return {
      status: "insufficient",
      score: null,
      explanation: `Insufficient evidence: ${evidence.attempted} objective answers recorded; ${MASTERY_MINIMUM_ATTEMPTS} unique attempts are required.`,
    };
  }

  const accuracy = evidence.correct / evidence.attempted;
  const recentAccuracy = evidence.recentAttempts
    ? evidence.recentCorrect / evidence.recentAttempts
    : accuracy;
  const difficultyBonus = (evidence.averageDifficulty - 1) * 0.05;
  const reviewBonus = Math.min(0.08, evidence.reviewCount * 0.02);
  const mistakePenalty = Math.min(0.18, evidence.repeatedMistakes * 0.04);
  const declinePenalty = evidence.declining ? 0.08 : 0;
  const score = Math.max(0, Math.min(100, Math.round(
    (0.55 * accuracy + 0.25 * recentAccuracy + 0.10 * (evidence.attempted / 20)
      + difficultyBonus + reviewBonus - mistakePenalty - declinePenalty) * 100,
  )));

  const status = score < 50 ? "low" : score < 75 ? "developing" : "proficient";
  return {
    status,
    score,
    explanation: `Estimate combines objective accuracy, recent performance, difficulty, review history, repeated mistakes, and evidence volume across ${evidence.attempted} unique questions or exposures.`,
  };
}

export function recommendDifficulty(
  accuracy: number | null,
  attempts: number,
  current: Difficulty,
  studentOverride: Difficulty | null = null,
): { difficulty: Difficulty; explanation: string } {
  if (studentOverride) {
    return { difficulty: studentOverride, explanation: "Your selected difficulty override is being used." };
  }
  if (attempts < MASTERY_MINIMUM_ATTEMPTS || accuracy === null) {
    return { difficulty: "intermediate", explanation: "At least five objective attempts are needed before changing difficulty." };
  }
  let difficulty: Difficulty = "intermediate";
  if (accuracy >= 0.80) difficulty = "hard";
  else if (accuracy < 0.50) difficulty = "easy";

  if (accuracy >= 0.80) {
    return { difficulty, explanation: "Sustained accuracy of at least 80% supports a harder question set." };
  }
  if (accuracy < 0.50) {
    return { difficulty, explanation: "Sustained accuracy below 50% recommends easier questions for reinforcement." };
  }
  return { difficulty: current === "hard" && accuracy >= 0.65 ? "hard" : difficulty,
    explanation: "Accuracy is mixed or moderate, so the recommendation remains at an intermediate level." };
}

export function scheduleSpacedReview(
  dueAt: Date,
  intervalIndex: number,
  demonstratedRecall: "again" | "hard" | "good",
): SpacedReview {
  const normalized = demonstratedRecall === "again"
    ? 0
    : demonstratedRecall === "hard"
      ? Math.max(0, Math.min(SPACED_INTERVAL_DAYS.length - 1, intervalIndex - 1))
      : Math.max(0, Math.min(SPACED_INTERVAL_DAYS.length - 1, intervalIndex));
  const intervalDays = SPACED_INTERVAL_DAYS[normalized];
  const next = new Date(dueAt);
  next.setUTCDate(next.getUTCDate() + intervalDays);
  return { intervalDays, dueAt: next.toISOString() };
}

export function createDailyStudyPlan(input: StudyPlanInput, startDate: Date, days = 14): StudyPlanDay[] {
  const minutes = Math.max(10, Math.min(240, Math.round(input.dailyMinutes)));
  const reviewMinutes = Math.max(5, Math.min(minutes, Math.round(input.reviewLengthMinutes)));
  const preferred = new Set(input.preferredWeekdays);
  const priority = input.prioritySubjectIds.length ? input.prioritySubjectIds : input.weakSubjects;
  const result: StudyPlanDay[] = [];

  for (let offset = 0; offset < days; offset += 1) {
    const date = new Date(startDate);
    date.setUTCDate(date.getUTCDate() + offset);
    const weekday = date.getUTCDay();
    if (!preferred.has(weekday)) continue;
    const focus = input.overdueCount > 0
      ? "Overdue review"
      : priority.length ? "Weak-area practice" : "Coverage review";
    const subjects = priority.length
      ? priority.slice(offset % Math.max(1, priority.length), offset % Math.max(1, priority.length) + 2)
      : ["General mixed review"];
    result.push({
      date: date.toISOString().slice(0, 10),
      minutes: Math.min(minutes, reviewMinutes + (offset % 3 === 0 ? 10 : 0)),
      focus,
      subjects,
    });
  }
  return result;
}

export type WeakAreaEvidence = {
  subjectKey: string;
  subjectLabel: string;
  attempted: number;
  correct: number;
  recentAttempted: number;
  recentCorrect: number;
  missedCount: number;
  reviewedCount: number;
};

export type WeakAreaResult = {
  subjectKey: string;
  subjectLabel: string;
  status: "insufficient" | "weak" | "developing" | "strong";
  accuracy: number | null;
  reason: string;
};

export function detectWeakAreas(evidence: WeakAreaEvidence[]): WeakAreaResult[] {
  return evidence.map((item) => {
    if (item.attempted < MASTERY_MINIMUM_ATTEMPTS) {
      return { subjectKey: item.subjectKey, subjectLabel: item.subjectLabel, status: "insufficient",
        accuracy: null, reason: `Only ${item.attempted} answered objective questions; more evidence is required.` };
    }
    const accuracy = item.correct / item.attempted;
    const recentAccuracy = item.recentAttempted ? item.recentCorrect / item.recentAttempted : accuracy;
    if (accuracy < 0.50 && recentAccuracy < 0.60) {
      return { subjectKey: item.subjectKey, subjectLabel: item.subjectLabel, status: "weak",
        accuracy: Math.round(accuracy * 100), reason: "Sustained low accuracy with enough objective evidence." };
    }
    if (accuracy < 0.75 || recentAccuracy < 0.75) {
      return { subjectKey: item.subjectKey, subjectLabel: item.subjectLabel, status: "developing",
        accuracy: Math.round(accuracy * 100), reason: "Accuracy is below the developing threshold or recent performance is declining." };
    }
    return { subjectKey: item.subjectKey, subjectLabel: item.subjectLabel, status: "strong",
      accuracy: Math.round(accuracy * 100), reason: "Accuracy meets the strong-area threshold with sufficient evidence." };
  });
}

export type ReviewCandidate = {
  key: string;
  weakSubject: boolean;
  missedCount: number;
  overdueDays: number;
  uncovered: boolean;
  difficulty: Difficulty;
};

export function prioritizeSmartReview(candidates: ReviewCandidate[]): Array<ReviewCandidate & { priorityScore: number; reason: string }> {
  return candidates.map((candidate) => {
    const priorityScore = Math.max(0, Math.min(100,
      (candidate.weakSubject ? 30 : 0)
      + Math.min(35, candidate.missedCount * 7)
      + Math.min(25, candidate.overdueDays * 5)
      + (candidate.uncovered ? 10 : 0)));
    const reasons: string[] = [];
    if (candidate.weakSubject) reasons.push("weak subject");
    if (candidate.missedCount) reasons.push(`${candidate.missedCount} missed answer${candidate.missedCount === 1 ? "" : "s"}`);
    if (candidate.overdueDays) reasons.push(`${candidate.overdueDays}-day overdue review`);
    if (candidate.uncovered) reasons.push("uncovered study material");
    reasons.push(`${candidate.difficulty} difficulty`);
    return { ...candidate, priorityScore, reason: `Recommended because of ${reasons.join(", ")}.` };
  }).sort((left, right) => right.priorityScore - left.priorityScore);
}
