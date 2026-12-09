export type OcrAccuracyResult = {
  characterAccuracy: number;
  wordAccuracy: number;
  characterErrorCount: number;
};

function levenshteinDistance(left: string, right: string): number {
  if (!left.length) return right.length;
  if (!right.length) return left.length;
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
    }
    previous.splice(0, previous.length, ...current);
  }
  return previous[right.length];
}

function normalizeText(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function calculateOcrAccuracy(extractedText: string, manuallyVerifiedText: string): OcrAccuracyResult {
  const extracted = normalizeText(extractedText);
  const verified = normalizeText(manuallyVerifiedText);
  if (!verified.length) {
    return { characterAccuracy: 0, wordAccuracy: 0, characterErrorCount: extracted.length };
  }
  const characterErrors = levenshteinDistance(extracted, verified);
  const extractedWords = extracted ? extracted.split(" ") : [];
  const verifiedWords = verified ? verified.split(" ") : [];
  let wordErrors = 0;
  const wordRows = Array.from({ length: extractedWords.length + 1 }, () => Array(verifiedWords.length + 1).fill(0));
  for (let index = 0; index <= extractedWords.length; index += 1) wordRows[index][0] = index;
  for (let index = 0; index <= verifiedWords.length; index += 1) wordRows[0][index] = index;
  for (let extractedIndex = 1; extractedIndex <= extractedWords.length; extractedIndex += 1) {
    for (let verifiedIndex = 1; verifiedIndex <= verifiedWords.length; verifiedIndex += 1) {
      wordRows[extractedIndex][verifiedIndex] = Math.min(
        wordRows[extractedIndex - 1][verifiedIndex] + 1,
        wordRows[extractedIndex][verifiedIndex - 1] + 1,
        wordRows[extractedIndex - 1][verifiedIndex - 1] + (extractedWords[extractedIndex - 1] === verifiedWords[verifiedIndex - 1] ? 0 : 1),
      );
    }
  }
  wordErrors = wordRows[extractedWords.length][verifiedWords.length];
  const characterAccuracy = Math.max(0, (1 - characterErrors / Math.max(verified.length, extracted.length, 1)) * 100);
  const wordAccuracy = Math.max(0, (1 - wordErrors / Math.max(verifiedWords.length, extractedWords.length, 1)) * 100);
  return {
    characterAccuracy: Number(characterAccuracy.toFixed(2)),
    wordAccuracy: Number(wordAccuracy.toFixed(2)),
    characterErrorCount: characterErrors,
  };
}
