import { z } from "zod";

export const responsePayloadSchema = z.union([
  z.string().max(8000),
  z.array(z.string().trim().min(1).max(500)).max(8),
]).nullable();

export function parseAssessmentResponsePayload(raw: FormDataEntryValue | null) {
  if (raw === null || raw === "") return responsePayloadSchema.safeParse(null);
  if (typeof raw !== "string") return { success: false as const };
  try {
    return responsePayloadSchema.safeParse(JSON.parse(raw));
  } catch {
    return { success: false as const };
  }
}
