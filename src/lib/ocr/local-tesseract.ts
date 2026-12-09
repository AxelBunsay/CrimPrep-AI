import "server-only";
import { createWorker, OEM, PSM } from "tesseract.js";
import path from "node:path";

export type LocalOcrResult = {
  text: string;
  confidence: number;
  uncertainTerms: Array<{ term: string; confidence: number }>;
};

export async function recognizeNotebookImage(input: Buffer): Promise<LocalOcrResult> {
  const worker = await createWorker(["eng", "fil"], OEM.LSTM_ONLY, {
    gzip: true,
    workerPath: path.join(process.cwd(), "node_modules/tesseract.js/src/worker-script/node/index.js"),
    corePath: path.join(process.cwd(), "node_modules/tesseract.js-core"),
    logger: () => undefined,
  });

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      preserve_interword_spaces: "1",
      user_defined_dpi: "300",
    });
    const result = await worker.recognize(input, undefined, { text: true, blocks: true });
    const text = result.data.text.trim();
    const confidence = Number.isFinite(result.data.confidence)
      ? Math.max(0, Math.min(100, result.data.confidence))
      : 0;
    const uncertainTerms = (result.data.blocks ?? [])
      .flatMap((block) => block.paragraphs ?? [])
      .flatMap((paragraph) => paragraph.lines ?? [])
      .flatMap((line) => line.words ?? [])
      .filter((word) => word.confidence < 70)
      .map((word) => ({
        term: word.text,
        confidence: Math.max(0, Math.min(100, word.confidence)),
      }))
      .filter((word) => word.term.trim().length > 0)
      .slice(0, 100);

    return { text, confidence, uncertainTerms };
  } finally {
    await worker.terminate();
  }
}
