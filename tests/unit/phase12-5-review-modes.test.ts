import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { selectReviewQuestions } from "../../src/lib/review/question-selection";

describe("Phase 12.5 review modes and flashcards", () => {
  it("defines the eight review strategies and private flashcard tables", () => {
    const migration = readFileSync("supabase/migrations/202612100001_phase12_5_review_modes_flashcards.sql", "utf8");
    for (const strategy of ["quick_quiz","subject_review","competency_review","cognitive_review","mistake_review","flashcard_review","mixed_review","timed_practice"]) {
      expect(migration).toContain(strategy);
    }
    expect(migration).toContain("flashcard_decks");
    expect(migration).toContain("flashcards");
    expect(migration).toContain("flashcard_review_history");
  });

  it("deduplicates and filters questions without fabricating availability", () => {
    const questions = [
      { id:"q1",subjectId:"s1",coverageAreaId:"c1",competencyId:"p1",bloomLevelId:"b1",difficulty:"easy",questionType:"multiple_choice",sourceType:"lesson" },
      { id:"q1",subjectId:"s1",coverageAreaId:"c1",competencyId:"p1",bloomLevelId:"b1",difficulty:"easy",questionType:"multiple_choice",sourceType:"lesson" },
      { id:"q2",subjectId:"s1",coverageAreaId:"c1",competencyId:"p1",bloomLevelId:"b2",difficulty:"hard",questionType:"identification",sourceType:"lesson" },
    ];
    const result = selectReviewQuestions(questions,{bloomLevelIds:["b1"],limit:5});
    expect(result.selected).toHaveLength(1);
    expect(result.available).toBe(1);
    expect(result.requested).toBe(5);
  });

  it("supports owner-safe spaced recall outcomes", () => {
    const action = readFileSync("src/app/actions/flashcards.ts", "utf8");
    expect(action).toContain("again");
    expect(action).toContain("hard");
    expect(action).toContain("good");
    expect(action).toContain("easy");
    expect(action).toContain("due_at");
  });

  it("provides a mistake-review route for submitted attempt history", () => {
    const page = readFileSync("src/app/(dashboard)/mistakes/page.tsx", "utf8");
    expect(page).toContain("Mistake Review");
    expect(page).toContain("Unanswered");
    expect(page).toContain("submitted");
  });
});
