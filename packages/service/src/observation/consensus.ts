import type { ConsensusResult, ObservationClaim, ObservationSource } from "@observatory/types";

export function analyzeConsensus(
  claims: ObservationClaim[],
  sources: ObservationSource[],
  minimumIndependentSources = 2,
): ConsensusResult {
  if (sources.length < minimumIndependentSources) {
    return { status: "insufficient", agreements: [], disagreements: [] };
  }
  const disagreements = claims
    .filter((claim) => claim.contradictionCount > 0)
    .map((claim) => ({
      normalizedSubject: claim.normalizedText,
      positions: [{ claimId: claim.id, sourceIds: sources.map((source) => source.id), relation: "contradicts" as const }],
    }));
  const agreements = claims
    .filter((claim) => claim.supportCount > 0 && claim.contradictionCount === 0)
    .map((claim) => ({ claimId: claim.id, supportingSourceIds: sources.map((source) => source.id) }));
  return {
    status: disagreements.length > 0 ? "disputed" : agreements.length > 0 ? "supported" : "mixed",
    agreements,
    disagreements,
  };
}
