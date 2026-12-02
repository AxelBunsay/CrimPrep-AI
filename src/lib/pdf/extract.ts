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

export async function extractPdfPages(bytes: Uint8Array): Promise<ExtractedPdf> {
  let document;

  try {
    document = await getDocumentProxy(bytes);
  } catch (error) {
    throw new Error(`PDF is invalid, corrupted, encrypted, or unsupported: ${error instanceof Error ? error.message : "unknown parser error"}`);
  }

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
}
