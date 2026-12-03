export type WeightedArea = {
  id: string;
  weightPercentage: number;
  sortOrder: number;
};

export type QuestionAllocation = WeightedArea & {
  allocatedObjectiveCount: number;
  allocatedEssayCount: number;
};

export function allocateWeightedCount(total: number, areas: readonly WeightedArea[]): Array<{ id: string; count: number }> {
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new RangeError("Question total must be a non-negative safe integer.");
  }
  if (!areas.length) {
    if (total === 0) return [];
    throw new RangeError("At least one weighted subject area is required.");
  }

  const seenIds = new Set<string>();
  const seenOrders = new Set<number>();
  for (const area of areas) {
    if (!area.id || seenIds.has(area.id)) throw new RangeError("Weighted subject area IDs must be unique and non-empty.");
    if (!Number.isSafeInteger(area.sortOrder) || area.sortOrder < 1 || seenOrders.has(area.sortOrder)) {
      throw new RangeError("Subject sort orders must be unique positive integers.");
    }
    if (!Number.isFinite(area.weightPercentage) || area.weightPercentage <= 0) {
      throw new RangeError("Subject weights must be positive finite numbers.");
    }
    seenIds.add(area.id);
    seenOrders.add(area.sortOrder);
  }

  const sortedAreas = [...areas].sort((left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id));
  const totalWeight = sortedAreas.reduce((sum, area) => sum + area.weightPercentage, 0);
  const quotas = sortedAreas.map((area) => {
    const exactCount = total * area.weightPercentage / totalWeight;
    const count = Math.floor(exactCount);
    return { id: area.id, sortOrder: area.sortOrder, count, remainder: exactCount - count };
  });
  let remainder = total - quotas.reduce((sum, quota) => sum + quota.count, 0);

  const byLargestRemainder = [...quotas].sort((left, right) =>
    right.remainder - left.remainder || left.sortOrder - right.sortOrder || left.id.localeCompare(right.id));
  for (let index = 0; index < remainder; index += 1) {
    byLargestRemainder[index].count += 1;
  }

  remainder = total - byLargestRemainder.reduce((sum, quota) => sum + quota.count, 0);
  if (remainder !== 0) throw new Error("Question allocation failed to conserve the requested total.");

  const counts = new Map(byLargestRemainder.map((quota) => [quota.id, quota.count]));
  return sortedAreas.map((area) => ({ id: area.id, count: counts.get(area.id) ?? 0 }));
}

export function allocateTosQuestions(
  objectiveCount: number,
  essayCount: number,
  areas: readonly WeightedArea[],
): QuestionAllocation[] {
  const objectives = new Map(allocateWeightedCount(objectiveCount, areas).map((entry) => [entry.id, entry.count]));
  const essays = new Map(allocateWeightedCount(essayCount, areas).map((entry) => [entry.id, entry.count]));
  return [...areas]
    .sort((left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id))
    .map((area) => ({
      ...area,
      allocatedObjectiveCount: objectives.get(area.id) ?? 0,
      allocatedEssayCount: essays.get(area.id) ?? 0,
    }));
}