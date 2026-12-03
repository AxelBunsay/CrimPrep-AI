import { describe, expect, it } from "vitest";
import { loginSchema, passwordSchema, profileSchema, registerSchema, recoverySchema } from "../../src/lib/validation/auth";
import { getSupabaseConfig } from "../../src/lib/supabase/config";
import { materialSchema, parseReviewFormData, reviewSchema, sectionSchema, subjectSchema } from "../../src/lib/validation/review";

describe("authentication validation", () => {
  it("accepts a strong password", () => {
    expect(passwordSchema.safeParse("StrongPass9!").success).toBe(true);
  });

  it("rejects weak passwords", () => {
    expect(passwordSchema.safeParse("weak").success).toBe(false);
  });

  it("requires matching registration passwords", () => {
    const result = registerSchema.safeParse({
      fullName: "Alex Reviewer",
      email: "alex@example.com",
      password: "StrongPass9!",
      confirmPassword: "DifferentPass9!",
    });
    expect(result.success).toBe(false);
  });

  it("normalizes and validates login input", () => {
    const result = loginSchema.safeParse({ email: "  REVIEWER@Example.com  ", password: "anything" });
    expect(result.success).toBe(true);
  });

  it("validates recovery email", () => {
    expect(recoverySchema.safeParse({ email: "reviewer@example.com" }).success).toBe(true);
  });

  it("reports missing Supabase configuration without throwing", () => {
    expect(getSupabaseConfig({})).toBeNull();
  });

  it("prefers the publishable key and supports the legacy anon key", () => {
    expect(getSupabaseConfig({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "publishable-value",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "legacy-value",
    })?.key).toBe("publishable-value");

    expect(getSupabaseConfig({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "legacy-value",
    })?.key).toBe("legacy-value");
  });

  it("accepts and rejects subject fields", () => {
    expect(subjectSchema.safeParse({ name: "Criminalistics", description: "", color: "#8B5CF6" }).success).toBe(true);
    expect(subjectSchema.safeParse({ name: "A", description: "", color: "red" }).success).toBe(false);
  });

  it("validates PDF and text material metadata", () => {
    expect(materialSchema.safeParse({ subjectId: "00000000-0000-4000-8000-000000000001", title: "Review Book", materialType: "pdf" }).success).toBe(true);
    expect(materialSchema.safeParse({ subjectId: "bad", title: "A", materialType: "pdf" }).success).toBe(false);
  });

  it("validates PDF page ranges", () => {
    expect(sectionSchema.safeParse({ materialId: "00000000-0000-4000-8000-000000000001", title: "Chapter One", pdfPageStart: 4, pdfPageEnd: 9 }).success).toBe(true);
    expect(sectionSchema.safeParse({ materialId: "00000000-0000-4000-8000-000000000001", title: "Chapter One", pdfPageStart: 9, pdfPageEnd: 4 }).success).toBe(false);
  });

  it("supports quiz, essay, and mixed review configuration", () => {
    const base = { title: "Licensure Review", difficulty: "mixed", timed: false, language: "english", subjectIds: ["00000000-0000-4000-8000-000000000001"] };
    expect(reviewSchema.safeParse({ ...base, format: "quiz", objectiveTypes: ["multiple_choice"], objectiveCount: 20, essayCount: 0 }).success).toBe(true);
    expect(reviewSchema.safeParse({ ...base, format: "essay", objectiveTypes: [], objectiveCount: 0, essayCount: 2 }).success).toBe(true);
    expect(reviewSchema.safeParse({ ...base, format: "mixed", objectiveTypes: ["multiple_choice"], objectiveCount: 10, essayCount: 2 }).success).toBe(true);
  });

  it("normalizes omitted format-specific question counts from submitted form data", () => {
    const makeForm = (format: string) => {
      const form = new FormData();
      form.set("title", "Synthetic Review");
      form.set("format", format);
      form.set("difficulty", "easy");
      form.set("language", "english");
      form.append("subjectId", "00000000-0000-4000-8000-000000000001");
      return form;
    };

    const quiz = makeForm("quiz");
    quiz.append("objectiveType", "multiple_choice");
    quiz.set("objectiveCount", "3");
    expect(parseReviewFormData(quiz).data).toMatchObject({ objectiveCount: 3, essayCount: 0 });

    const essay = makeForm("essay");
    essay.set("essayCount", "2");
    expect(parseReviewFormData(essay).data).toMatchObject({ objectiveCount: 0, essayCount: 2 });
  });

  it("keeps Custom Review as the default and validates PRC TOS selections independently", () => {
    const makeForm = () => {
      const form = new FormData();
      form.set("title", "Synthetic Review");
      form.set("format", "quiz");
      form.set("difficulty", "easy");
      form.set("language", "english");
      form.append("objectiveType", "multiple_choice");
      form.set("objectiveCount", "3");
      return form;
    };

    const custom = makeForm();
    custom.append("subjectId", "00000000-0000-4000-8000-000000000001");
    expect(parseReviewFormData(custom)).toMatchObject({ success: true, data: { reviewMode: "custom" } });

    const tos = makeForm();
    tos.set("reviewMode", "prc_tos");
    tos.set("examBlueprintId", "00000000-0000-4000-8000-000000000010");
    tos.append("tosSubjectId", "00000000-0000-4000-8000-000000000011");
    expect(parseReviewFormData(tos)).toMatchObject({ success: true, data: { reviewMode: "prc_tos", subjectIds: [] } });

    const missingArea = makeForm();
    missingArea.set("reviewMode", "prc_tos");
    missingArea.set("examBlueprintId", "00000000-0000-4000-8000-000000000010");
    expect(parseReviewFormData(missingArea).success).toBe(false);
  });

  it("rejects invalid or empty review configurations", () => {
    expect(reviewSchema.safeParse({ title: "", format: "mixed", objectiveTypes: [], objectiveCount: 0, essayCount: 0, difficulty: "mixed", timed: false, language: "english", subjectIds: [] }).success).toBe(false);
  });

  it("rejects invalid profile fields", () => {
    expect(profileSchema.safeParse({ fullName: "", avatarUrl: "not-a-url" }).success).toBe(false);
  });
});
