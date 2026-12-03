export type TosFingerprintSubject = {
  id: string;
  code: string;
  weightPercentage: number;
  objectiveCount: number;
  essayCount: number;
  competencyCodes: string[];
  sourceChunks: Array<{
    id: string;
    content: string;
    pdfPageStart: number | null;
    pdfPageEnd: number | null;
  }>;
};

export type TosFingerprintInput = {
  blueprintId: string;
  blueprintCode: string;
  blueprintVersion: number;
  format: string;
  objectiveTypes: string[];
  difficulty: string;
  language: string;
  timed: boolean;
  personalNotes: string;
  subjects: TosFingerprintSubject[];
};

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function createTosFingerprints(input: TosFingerprintInput) {
  const sourceFingerprint = await sha256(JSON.stringify(input.subjects
    .filter((subject) => subject.objectiveCount + subject.essayCount > 0)
    .map((subject) => ({
      subjectId: subject.id,
      subjectCode: subject.code,
      sourceChunks: subject.sourceChunks.map((chunk) => ({
        id: chunk.id,
        content: chunk.content,
        pdfPageStart: chunk.pdfPageStart,
        pdfPageEnd: chunk.pdfPageEnd,
      })),
    }))));
  const configurationFingerprint = await sha256(JSON.stringify({
    mode: "prc_tos",
    blueprintId: input.blueprintId,
    blueprintCode: input.blueprintCode,
    blueprintVersion: input.blueprintVersion,
    format: input.format,
    objectiveTypes: input.objectiveTypes,
    difficulty: input.difficulty,
    language: input.language,
    timed: input.timed,
    personalNotes: input.personalNotes,
    subjects: input.subjects.map((subject) => ({
      id: subject.id,
      code: subject.code,
      weightPercentage: subject.weightPercentage,
      objectiveCount: subject.objectiveCount,
      essayCount: subject.essayCount,
      competencyCodes: [...subject.competencyCodes].sort(),
    })),
  }));
  return { sourceFingerprint, configurationFingerprint };
}