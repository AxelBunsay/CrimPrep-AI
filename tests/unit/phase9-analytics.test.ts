import { describe, expect, it } from "vitest";
import {
  MASTERY_MINIMUM_ATTEMPTS,
  createDailyStudyPlan,
  detectWeakAreas,
  estimateMastery,
  prioritizeSmartReview,
  recommendDifficulty,
  scheduleSpacedReview,
} from "../../src/lib/analytics/phase9";

describe("Phase 9 mastery and adaptive recommendations", () => {
  it("distinguishes insufficient evidence and does not classify a single miss as weak", () => {
    expect(estimateMastery({
      attempted: 1, correct: 0, recentCorrect: 0, recentAttempts: 1,
      repeatedMistakes: 1, reviewCount: 0, averageDifficulty: 1, declining: false,
    })).toMatchObject({ status: "insufficient", score: null });
    expect(MASTERY_MINIMUM_ATTEMPTS).toBe(5);
  });

  it("returns explainable mastery thresholds", () => {
    const proficient = estimateMastery({
      attempted: 20, correct: 18, recentCorrect: 8, recentAttempts: 10,
      repeatedMistakes: 0, reviewCount: 3, averageDifficulty: 2, declining: false,
    });
    expect(proficient.status).toBe("proficient");
    expect(proficient.score).not.toBeNull();
  });

  it("uses sustained accuracy boundaries for difficulty recommendations", () => {
    expect(recommendDifficulty(0.90, 10, "intermediate").difficulty).toBe("hard");
    expect(recommendDifficulty(0.40, 10, "hard").difficulty).toBe("easy");
    expect(recommendDifficulty(0.40, 3, "hard").difficulty).toBe("intermediate");
  });

  it("respects explicit student difficulty overrides", () => {
    expect(recommendDifficulty(0.90, 20, "hard", "easy").difficulty).toBe("easy");
  });

  it("detects weak subjects only with sufficient evidence", () => {
    expect(detectWeakAreas([
      { subjectKey: "law", subjectLabel: "Law", attempted: 12, correct: 4, recentAttempted: 6, recentCorrect: 2, missedCount: 8, reviewedCount: 1 },
      { subjectKey: "custom", subjectLabel: "Custom", attempted: 2, correct: 0, recentAttempted: 2, recentCorrect: 0, missedCount: 2, reviewedCount: 0 },
    ])).toEqual([
      expect.objectContaining({ status: "weak", subjectKey: "law" }),
      expect.objectContaining({ status: "insufficient", subjectKey: "custom" }),
    ]);
  });
});

describe("Phase 9 scheduling and review prioritization", () => {
  it("uses deterministic 1, 3, 7, 14, 30-day defaults", () => {
    const base = new Date("2026-12-03T00:00:00.000Z");
    expect(scheduleSpacedReview(base, 0, "good").intervalDays).toBe(1);
    expect(scheduleSpacedReview(base, 1, "good").intervalDays).toBe(3);
    expect(scheduleSpacedReview(base, 2, "good").intervalDays).toBe(7);
    expect(scheduleSpacedReview(base, 3, "good").intervalDays).toBe(14);
    expect(scheduleSpacedReview(base, 4, "good").intervalDays).toBe(30);
  });

  it("adjusts recall outcomes and handles interval boundaries", () => {
    const base = new Date("2026-12-03T00:00:00.000Z");
    expect(scheduleSpacedReview(base, 3, "again").intervalDays).toBe(1);
    expect(scheduleSpacedReview(base, 4, "again").intervalDays).toBe(1);
  });

  it("timezone-aware ISO scheduling remains an UTC instant", () => {
    const scheduled = scheduleSpacedReview(new Date("2026-12-03T16:00:00+08:00"), 0, "good");
    expect(scheduled.dueAt).toBe("2026-12-04T08:00:00.000Z");
  });

  it("prioritizes weak, missed, overdue, uncovered review candidates", () => {
    const [top] = prioritizeSmartReview([
      { key: "covered", weakSubject: false, missedCount: 0, overdueDays: 0, uncovered: false, difficulty: "easy" },
      { key: "priority", weakSubject: true, missedCount: 3, overdueDays: 4, uncovered: true, difficulty: "hard" },
    ]);
    expect(top.key).toBe("priority");
    expect(top.priorityScore).toBeGreaterThan(70);
  });

  it("creates capped weekday plans and never penalizes preferred-day gaps", () => {
    const plan = createDailyStudyPlan({
      timezone: "Asia/Manila",
      targetDate: null,
      dailyMinutes: 300,
      preferredWeekdays: [1, 3, 5],
      prioritySubjectIds: ["law", "forensics"],
      reviewLengthMinutes: 200,
      weakSubjects: [],
      overdueCount: 2,
    }, new Date("2026-12-06T00:00:00.000Z"), 14);
    expect(plan.every((day) => day.minutes <= 240)).toBe(true);
    expect(plan.every((day) => [1, 3, 5].includes(new Date(`${day.date}T00:00:00Z`).getUTCDay()))).toBe(true);
  });
});
