import { allocateWeightedCount, type WeightedArea } from "@/lib/tos/allocation";
export type MockSubject = WeightedArea & { name: string; available: number };
export const MOCK_PRESETS = [60, 120, 180] as const;
export function planMockExam(count: number, subjects: readonly MockSubject[]) {
  const allocation = allocateWeightedCount(count, subjects).map(row => ({ ...row,
    available: subjects.find(s => s.id === row.id)!.available,
    shortage: Math.max(0, row.count - subjects.find(s => s.id === row.id)!.available),
  }));
  return { allocation, supported: count > 0 && allocation.every(row => row.count > 0 && row.shortage === 0) };
}
export function largestSupportedMock(subjects: readonly MockSubject[]) {
  let largest = 0;
  for (let count = 1; count <= 180; count++) if (planMockExam(count, subjects).supported) largest = count;
  return largest;
}
