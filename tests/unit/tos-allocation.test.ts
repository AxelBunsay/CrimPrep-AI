import { describe, expect, it } from "vitest";
import { allocateTosQuestions, allocateWeightedCount, type WeightedArea } from "../../src/lib/tos/allocation";

const officialAreas: WeightedArea[] = [
  { id: "criminal-law", weightPercentage: 20, sortOrder: 1 },
  { id: "crime-detection", weightPercentage: 20, sortOrder: 2 },
  { id: "criminology", weightPercentage: 20, sortOrder: 3 },
  { id: "law-enforcement", weightPercentage: 15, sortOrder: 4 },
  { id: "forensic-science", weightPercentage: 15, sortOrder: 5 },
  { id: "correctional", weightPercentage: 10, sortOrder: 6 },
];

describe("PRC TOS question allocation", () => {
  it("allocates objective and essay counts independently while conserving both totals", () => {
    const allocations = allocateTosQuestions(17, 7, officialAreas);
    expect(allocations.reduce((sum, area) => sum + area.allocatedObjectiveCount, 0)).toBe(17);
    expect(allocations.reduce((sum, area) => sum + area.allocatedEssayCount, 0)).toBe(7);
    expect(allocations.map((area) => area.allocatedObjectiveCount)).toEqual([3, 3, 3, 3, 3, 2]);
    expect(allocations.map((area) => area.allocatedEssayCount)).toEqual([2, 1, 1, 1, 1, 1]);
  });

  it("uses stable official sort order to resolve equal remainders and small totals", () => {
    expect(allocateWeightedCount(1, officialAreas)).toEqual([
      { id: "criminal-law", count: 1 },
      { id: "crime-detection", count: 0 },
      { id: "criminology", count: 0 },
      { id: "law-enforcement", count: 0 },
      { id: "forensic-science", count: 0 },
      { id: "correctional", count: 0 },
    ]);
    expect(allocateWeightedCount(3, officialAreas).map((area) => area.count)).toEqual([1, 1, 1, 0, 0, 0]);
  });

  it("normalizes weights for selected-subject practice", () => {
    expect(allocateWeightedCount(3, [officialAreas[0], officialAreas[5]])).toEqual([
      { id: "criminal-law", count: 2 },
      { id: "correctional", count: 1 },
    ]);
  });

  it("returns zero allocations without inventing questions", () => {
    expect(allocateWeightedCount(0, officialAreas).every((area) => area.count === 0)).toBe(true);
    expect(allocateTosQuestions(0, 0, []).length).toBe(0);
  });

  it("rejects invalid totals, empty positive-weight sets, and invalid weights", () => {
    expect(() => allocateWeightedCount(-1, officialAreas)).toThrow(RangeError);
    expect(() => allocateWeightedCount(1.5, officialAreas)).toThrow(RangeError);
    expect(() => allocateWeightedCount(1, [])).toThrow(RangeError);
    expect(() => allocateWeightedCount(1, [{ id: "bad", weightPercentage: 0, sortOrder: 1 }])).toThrow(RangeError);
  });
});