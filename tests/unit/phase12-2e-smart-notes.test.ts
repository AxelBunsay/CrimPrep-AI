import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { calculateOcrAccuracy } from "../../src/lib/ocr/accuracy";

describe("Phase 12.2E Smart Notes", () => {
  it("defines private note, page, revision, processing, and curriculum tables", () => {
    const migration = readFileSync("supabase/migrations/202612070001_phase12_2e_smart_notes.sql", "utf8");
    for (const table of ["smart_notes", "smart_note_pages", "smart_note_revisions", "smart_note_processing_jobs", "smart_note_curriculum_links"]) {
      expect(migration).toContain(`public.${table}`);
    }
  });

  it("uses a private smart-notes bucket and owner-scoped storage policies", () => {
    const migration = readFileSync("supabase/migrations/202612070001_phase12_2e_smart_notes.sql", "utf8");
    expect(migration).toContain("'smart-notes','smart-notes',false");
    expect(migration).toContain("owner read smart note files");
    expect(migration).toContain("owner delete smart note files");
  });

  it("supports deterministic mock OCR and owner revision data", () => {
    const action = readFileSync("src/app/actions/smart-notes.ts", "utf8");
    expect(action).toContain("deterministic_mock");
    expect(action).toContain("No real handwriting recognition was performed");
    expect(action).toContain("revision_type: approved ? \"approved\" : \"user_edit\"");
    expect(action).toContain('process.env.SMART_NOTES_MOCK_OCR_ENABLED !== "true"');
  });

  it("implements local Tesseract OCR and requires explicit consent", () => {
    const action = readFileSync("src/app/actions/smart-notes.ts", "utf8");
    const adapter = readFileSync("src/lib/ocr/local-tesseract.ts", "utf8");
    expect(action).toContain("runSmartNoteOcr");
    expect(action).toContain("Explicit consent is required");
    expect(action).toContain("processor: \"local\"");
    expect(adapter).toContain("[\"eng\", \"fil\"]");
  });

  it("adds per-page processing and processed image metadata additively", () => {
    const migration = readFileSync("supabase/migrations/202612070003_phase12_2e_smart_note_ocr_completion.sql", "utf8");
    expect(migration).toContain("processed_storage_path");
    expect(migration).toContain("recognition_status");
    expect(migration).toContain("recognition_confidence");
  });

  it("compares extracted text against a manually verified transcription", () => {
    expect(calculateOcrAccuracy("The cat sat", "The cat sat")).toMatchObject({
      characterAccuracy: 100,
      wordAccuracy: 100,
      characterErrorCount: 0,
    });
    const imperfect = calculateOcrAccuracy("The cta sat", "The cat sat");
    expect(imperfect.characterAccuracy).toBeGreaterThan(80);
    expect(imperfect.wordAccuracy).toBeLessThan(100);
  });

  it("preserves Smart Note provenance in Review Studio", () => {
    const migration = readFileSync("supabase/migrations/202612070002_phase12_2e_smart_note_assessment_sources.sql", "utf8");
    expect(migration).toContain("review_session_smart_note_sources");
    expect(migration).toContain("source_snapshot");
  });
});
