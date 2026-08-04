import type { ObservationClaim, ObservationChangesResult } from "@observatory/types";
import { normalizeClaim } from "./fingerprint.js";

export function compareClaims(
  before: ObservationClaim[],
  after: ObservationClaim[],
  currentStatus: "complete" | "partial" | "failed",
): Omit<ObservationChangesResult, "currentObservationId" | "baselineObservationId"> {
  const unmatchedBefore = [...before];
  const addedClaims: ObservationClaim[] = [];
  const removedClaims: ObservationClaim[] = [];
  const modifiedClaims: Array<{ before: ObservationClaim; after: ObservationClaim; similarity: number }> = [];
  const unchangedClaimIds: string[] = [];
  for (const current of after) {
    const exactIndex = unmatchedBefore.findIndex(
      (candidate) => normalizeClaim(candidate.normalizedText ?? candidate.text) === normalizeClaim(current.normalizedText ?? current.text),
    );
    if (exactIndex >= 0) {
      const previous = unmatchedBefore.splice(exactIndex, 1)[0];
      if (previous) unchangedClaimIds.push(previous.id);
      continue;
    }
    let bestIndex = -1;
    let bestSimilarity = 0;
    unmatchedBefore.forEach((candidate, index) => {
      const similarity = tokenSimilarity(candidate.text, current.text);
      if (similarity > bestSimilarity) {
        bestSimilarity = similarity;
        bestIndex = index;
      }
    });
    if (bestIndex >= 0 && bestSimilarity >= 0.35) {
      const previous = unmatchedBefore.splice(bestIndex, 1)[0];
      if (previous) modifiedClaims.push({ before: previous, after: current, similarity: bestSimilarity });
    } else {
      addedClaims.push(current);
    }
  }
  if (currentStatus === "partial") {
    unchangedClaimIds.push(...unmatchedBefore.map((claim) => claim.id));
  } else {
    removedClaims.push(...unmatchedBefore);
  }
  return {
    changed: addedClaims.length > 0 || removedClaims.length > 0 || modifiedClaims.length > 0,
    changeSummary: `added=${addedClaims.length}, removed=${removedClaims.length}, modified=${modifiedClaims.length}`,
    addedClaims,
    removedClaims,
    modifiedClaims,
    unchangedClaimIds,
  };
}

export function tokenSimilarity(left: string, right: string): number {
  const a = new Set(normalizeClaim(left).split(" ").filter(Boolean));
  const b = new Set(normalizeClaim(right).split(" ").filter(Boolean));
  const union = new Set([...a, ...b]);
  if (union.size === 0) return 1;
  return [...a].filter((token) => b.has(token)).length / union.size;
}
