export type PromptSourceChunk = { id: string; page: number | null; content: string };
export type BoundedPromptPayload = Record<string, unknown> & {
  sourceChunks: PromptSourceChunk[];
  personalNotes?: string;
};

const MIN_SOURCE_CHARS = 40;
const MAX_PERSONAL_NOTE_CHARS = 1500;

function takeCodePoints(value: string, count: number): string {
  return Array.from(value).slice(0, count).join("");
}

export function buildBoundedPrompt(payload: BoundedPromptPayload, maxChars = 16_000) {
  if (!Number.isInteger(maxChars) || maxChars < 256) throw new RangeError("Prompt character budget must be an integer of at least 256.");
  const notes = Array.from((payload.personalNotes ?? "").trim()).slice(0, MAX_PERSONAL_NOTE_CHARS).join("");
  let includedNotes = notes;
  const sourceChunks: PromptSourceChunk[] = [];
  const serialize = () => JSON.stringify({ ...payload, personalNotes: includedNotes, sourceChunks });

  while (serialize().length > maxChars && includedNotes.length) {
    includedNotes = takeCodePoints(includedNotes, Math.floor(Array.from(includedNotes).length / 2));
  }
  if (serialize().length > maxChars) return null;

  let truncated = notes !== (payload.personalNotes ?? "").trim();
  for (const chunk of payload.sourceChunks) {
    if (!chunk.id || typeof chunk.content !== "string") continue;
    const full = { ...chunk };
    sourceChunks.push(full);
    if (serialize().length <= maxChars) continue;
    sourceChunks.pop();

    const characters = Array.from(chunk.content);
    let low = 0;
    let high = characters.length;
    let best = 0;
    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      sourceChunks.push({ ...chunk, content: characters.slice(0, middle).join("") });
      const fits = serialize().length <= maxChars;
      sourceChunks.pop();
      if (fits) {
        best = middle;
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }
    if (best >= MIN_SOURCE_CHARS) {
      sourceChunks.push({ ...chunk, content: characters.slice(0, best).join("") });
      truncated = true;
    }
    break;
  }

  if (!sourceChunks.length || sourceChunks.every((chunk) => chunk.content.trim().length < MIN_SOURCE_CHARS)) return null;
  const content = serialize();
  if (content.length > maxChars) return null;
  return {
    content,
    sourceChunkIds: sourceChunks.map((chunk) => chunk.id),
    includedSourceCount: sourceChunks.length,
    truncated,
    characterCount: content.length,
  };
}
