import { describe, expect, it } from "vitest";
import { extractPdfPages, isSupportedPdfSize, MAX_PDF_SIZE_BYTES } from "../../src/lib/pdf/extract";

function syntheticPdfBuffer() {
  const stream = "BT /F1 14 Tf 50 740 Td (Synthetic educational source supports documented authority and narrow scope with review.) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "ascii");
}

describe("PDF extraction", () => {
  it("enforces the supported PDF size range", () => {
    expect(isSupportedPdfSize(1)).toBe(true);
    expect(isSupportedPdfSize(MAX_PDF_SIZE_BYTES)).toBe(true);
    expect(isSupportedPdfSize(0)).toBe(false);
    expect(isSupportedPdfSize(MAX_PDF_SIZE_BYTES + 1)).toBe(false);
    expect(isSupportedPdfSize(Number.POSITIVE_INFINITY)).toBe(false);
  });

  it("rejects invalid or corrupted PDF bytes", async () => {
    await expect(extractPdfPages(new TextEncoder().encode("not a pdf"))).rejects.toThrow(/not a PDF|invalid|corrupted|encrypted|unsupported/i);
  });

  it("rejects non-PDF file content independently of upload MIME metadata", async () => {
    await expect(extractPdfPages(new TextEncoder().encode("<html>not a PDF</html>"))).rejects.toThrow("File content is not a PDF.");
  });

  it("still parses the document after a PDF header is present", async () => {
    await expect(extractPdfPages(new TextEncoder().encode("%PDF-1.7\ntruncated document"))).rejects.toThrow(/invalid|corrupted|encrypted|unsupported/i);
  });

  it("does not expose an extraction success for empty bytes", async () => {
    await expect(extractPdfPages(new Uint8Array())).rejects.toThrow(/not a PDF|invalid|corrupted|encrypted|unsupported/i);
  });

  it("extracts usable text from the Phase 7 uploaded PDF fixture", async () => {
    const extracted = await extractPdfPages(new Uint8Array(syntheticPdfBuffer()));
    expect(extracted.totalPages).toBe(1);
    expect(extracted.pages[0].text).toContain("documented authority and narrow scope");
  });
});
