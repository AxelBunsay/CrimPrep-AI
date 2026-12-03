import { describe, expect, it } from "vitest";
import { createTosFingerprints, type TosFingerprintInput } from "../../src/lib/tos/fingerprints";

const base: TosFingerprintInput = {
  blueprintId: "blueprint-v1-id",
  blueprintCode: "PRC_LEC",
  blueprintVersion: 1,
  format: "quiz",
  objectiveTypes: ["multiple_choice"],
  difficulty: "easy",
  language: "english",
  timed: false,
  personalNotes: "",
  subjects: [{
    id: "subject-a",
    code: "criminal_law_jurisprudence",
    weightPercentage: 20,
    objectiveCount: 2,
    essayCount: 0,
    competencyCodes: [],
    sourceChunks: [{ id: "chunk-a", content: "Verified user study material.", pdfPageStart: null, pdfPageEnd: null }],
  }],
};

describe("TOS generation fingerprints", () => {
  it("separates blueprint versions even when source material is unchanged", async () => {
    const first = await createTosFingerprints(base);
    const second = await createTosFingerprints({ ...base, blueprintId: "blueprint-v2-id", blueprintVersion: 2 });
    expect(second.sourceFingerprint).toBe(first.sourceFingerprint);
    expect(second.configurationFingerprint).not.toBe(first.configurationFingerprint);
  });

  it("separates subject coverage and allocations", async () => {
    const first = await createTosFingerprints(base);
    const second = await createTosFingerprints({
      ...base,
      subjects: [{ ...base.subjects[0], objectiveCount: 1, competencyCodes: ["verified-competency-a"] }],
    });
    expect(second.configurationFingerprint).not.toBe(first.configurationFingerprint);
  });

  it("separates source-content changes", async () => {
    const first = await createTosFingerprints(base);
    const second = await createTosFingerprints({
      ...base,
      subjects: [{ ...base.subjects[0], sourceChunks: [{ ...base.subjects[0].sourceChunks[0], content: "A different source." }] }],
    });
    expect(second.sourceFingerprint).not.toBe(first.sourceFingerprint);
  });
});