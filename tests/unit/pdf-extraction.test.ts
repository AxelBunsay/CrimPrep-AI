import { describe, expect, it } from "vitest";
import { extractPdfPages } from "../../src/lib/pdf/extract";

describe("PDF extraction", () => {
  it("rejects invalid or corrupted PDF bytes", async () => {
    await expect(extractPdfPages(new TextEncoder().encode("not a pdf"))).rejects.toThrow(/invalid|corrupted|encrypted|unsupported/i);
  });

  it("does not expose an extraction success for empty bytes", async () => {
    await expect(extractPdfPages(new Uint8Array())).rejects.toThrow(/invalid|corrupted|encrypted|unsupported/i);
  });
});
