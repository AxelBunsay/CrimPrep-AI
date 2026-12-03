import { describe, expect, it } from "vitest";
import { parseAssessmentResponsePayload } from "../../src/lib/assessments/response-payload";

describe("assessment response payload validation", () => {
  it("treats missing, cleared, and JSON-null responses as unanswered", () => {
    expect(parseAssessmentResponsePayload(null)).toMatchObject({ success: true, data: null });
    expect(parseAssessmentResponsePayload("")).toMatchObject({ success: true, data: null });
    expect(parseAssessmentResponsePayload("null")).toMatchObject({ success: true, data: null });
    expect(parseAssessmentResponsePayload('""')).toMatchObject({ success: true, data: "" });
    expect(parseAssessmentResponsePayload('"   "')).toMatchObject({ success: true, data: "   " });
  });

  it("accepts an empty multiple-response selection and rejects malformed choice arrays", () => {
    expect(parseAssessmentResponsePayload("[]")).toMatchObject({ success: true, data: [] });
    for (const raw of [
      '["valid","   "]',
      '["valid",null]',
      '["valid",3]',
      JSON.stringify(Array.from({ length: 9 }, (_, index) => `choice-${index}`)),
      JSON.stringify(["x".repeat(501)]),
      "{",
    ]) {
      expect(parseAssessmentResponsePayload(raw).success).toBe(false);
    }
  });
});
