import { definePDFJSModule, extractText, getDocumentProxy, inspectPages } from "unpdf";

definePDFJSModule(() => import("pdfjs-dist/legacy/build/pdf.mjs"));

export type ExtractedPage = {
  pageNumber: number;
  text: string;
};

export type ExtractedPdf = {
  totalPages: number;
  pages: ExtractedPage[];
  outlines: Array<{ title: string; pageNumber: number | null }>;
};

export const MAX_PDF_SIZE_BYTES = 20 * 1024 * 1024;
const PDF_HEADER_SEARCH_BYTES = 1024;

export function isSupportedPdfSize(size: number): boolean {
  return Number.isSafeInteger(size) && size > 0 && size <= MAX_PDF_SIZE_BYTES;
}

export async function extractPdfPages(bytes: Uint8Array): Promise<ExtractedPdf> {
  const header = new TextDecoder().decode(bytes.subarray(0, PDF_HEADER_SEARCH_BYTES));
  if (!/%PDF-\d\.\d/.test(header)) {
    throw new Error("File content is not a PDF.");
  }

  let document;

  try {
    document = await getDocumentProxy(bytes);
  } catch {
    throw new Error("PDF is invalid, corrupted, encrypted, or unsupported.");
  }

  try {
    const inspection = await inspectPages(document);
    const extracted = await extractText(document, { mergePages: false });
    const pages = extracted.text.map((text, index) => ({ pageNumber: index + 1, text: text.trim() }));

    const usableTextLength = pages.reduce((total, page) => total + page.text.length, 0);
    const scannedPages = inspection.pages.filter((page) => page.textLength > 0 && page.invisibleTextLength / page.textLength > 0.5);
    if (usableTextLength < 40 || scannedPages.length === pages.length) {
      throw new Error("PDF has no usable extracted text. It may be scanned or contain only images.");
    }

    let outlines: Array<{ title: string; pageNumber: number | null }> = [];
    try {
      const outline = await document.getOutline();
      outlines = (outline ?? []).map((item) => ({ title: item.title, pageNumber: null }));
    } catch {
      outlines = [];
    }

    return { totalPages: extracted.totalPages, pages, outlines };
  } finally {
    await document.loadingTask.destroy();
  }
}
