import type {
  Evidence,
  ObservationClaim,
  ObservationEvidence,
} from "@observatory/types";
import { ObservationError } from "../errors.js";
import { fingerprintClaim, normalizeClaim } from "./fingerprint.js";

export interface ClaimSourceInput {
  id: string;
  url: string;
  title: string;
  content: string;
}

export interface EvidenceInput {
  id?: string;
  sourceId?: string;
  source?: string;
  claimId?: string;
  relation: ObservationEvidence["relation"];
  evidenceText?: string;
  heading?: string;
  paragraphIndex?: number;
  selector?: string;
  confidence?: number;
}

export function extractClaims(sources: ClaimSourceInput[]): ObservationClaim[] {
  return sources.flatMap((source) =>
    splitSentences(source.content).map((text, index) => ({
      id: `claim-${source.id}-${index + 1}`,
      text,
      normalizedText: normalizeClaim(text),
      confidence: 0.45,
      supportCount: 0,
      contradictionCount: 0,
      evidenceIds: [],
    })),
  );
}

export function linkEvidence(
  claims: ObservationClaim[],
  inputs: EvidenceInput[],
  maxChars: number,
  validSourceIds?: ReadonlySet<string>,
): ObservationEvidence[] {
  const claimMap = new Map(claims.map((claim) => [claim.id, claim]));
  const sourceIds = new Set(inputs.map((input) => input.sourceId ?? input.source));
  const linked: ObservationEvidence[] = [];
  for (const [index, input] of inputs.entries()) {
    const sourceId = input.sourceId ?? input.source;
    if (!sourceId || (validSourceIds ? !validSourceIds.has(sourceId) : !sourceIds.has(sourceId))) {
      throw new ObservationError("EXTRACTION_FAILED");
    }
    const claim = input.claimId
      ? claimMap.get(input.claimId)
      : claims.find((candidate) =>
          input.evidenceText ? candidate.text.includes(input.evidenceText.slice(0, 30)) : true,
        );
    if (!claim) throw new ObservationError("EXTRACTION_FAILED");
    const evidence: ObservationEvidence = {
      id: input.id ?? `evidence-${index + 1}-${fingerprintClaim(claim.text).slice(0, 12)}`,
      claimId: claim.id,
      sourceId,
      relation: input.relation,
      evidenceText: input.evidenceText?.slice(0, Math.max(0, maxChars)),
      heading: input.heading,
      paragraphIndex: input.paragraphIndex,
      selector: input.selector,
      confidence: Math.min(1, Math.max(0, input.confidence ?? 0.45)),
    };
    linked.push(evidence);
    claim.evidenceIds.push(evidence.id);
    if (evidence.relation === "supports") claim.supportCount += 1;
    if (evidence.relation === "contradicts") claim.contradictionCount += 1;
  }
  return linked;
}

export function toLegacyEvidence(
  evidence: ObservationEvidence[],
  sources: Array<{ id: string; url: string }>,
): Evidence[] {
  const urls = new Map(sources.map((source) => [source.id, source.url]));
  return evidence.flatMap((item) => {
    const url = urls.get(item.sourceId);
    return url ? [{ source: url, claim: item.evidenceText ?? item.claimId, sources: [url] }] : [];
  });
}

function splitSentences(content: string): string[] {
  return content
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?。！？])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .slice(0, 20);
}
