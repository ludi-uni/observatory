import type { NoveltyResult } from "@observatory/types";
import { normalizeUrl, fingerprintTopic } from "./fingerprint.js";

export interface NoveltyObservationInput {
  observationId: string;
  topic: string;
  sourceUrls: string[];
  contentHashes: string[];
  claimFingerprints: string[];
  title: string;
  eventClusterId?: string;
}

export function calculateNovelty(
  current: NoveltyObservationInput,
  history: NoveltyObservationInput[],
  seen?: { observationIds?: string[]; sourceUrls?: string[]; fingerprints?: string[]; externalIds?: string[] },
): NoveltyResult {
  let score = 1;
  const relatedObservationIds: string[] = [];
  const reasons: string[] = [];
  let duplicateOfObservationId: string | undefined;
  const currentUrls = new Set(current.sourceUrls.map(safeNormalize));
  for (const previous of history) {
    const previousUrls = new Set(previous.sourceUrls.map(safeNormalize));
    const urlOverlap = [...currentUrls].some((url) => previousUrls.has(url));
    const hashOverlap = current.contentHashes.some((hash) => previous.contentHashes.includes(hash));
    const claimOverlap = current.claimFingerprints.some((fingerprint) => previous.claimFingerprints.includes(fingerprint));
    if (urlOverlap || hashOverlap) {
      duplicateOfObservationId ??= previous.observationId;
      score = Math.min(score, 0.05);
      reasons.push(urlOverlap ? "normalized canonical URL matches" : "content hash matches");
    } else if (claimOverlap || current.eventClusterId === previous.eventClusterId) {
      relatedObservationIds.push(previous.observationId);
      score = Math.min(score, 0.35);
      reasons.push(current.eventClusterId === previous.eventClusterId ? "same event cluster" : "claim fingerprint overlaps");
    } else if (fingerprintTopic(current.topic) === fingerprintTopic(previous.topic)) {
      relatedObservationIds.push(previous.observationId);
      score = Math.min(score, 0.65);
      reasons.push("topic fingerprint matches");
    }
  }
  if (seen?.observationIds?.includes(current.observationId)) {
    score = Math.min(score, 0.1);
    reasons.push("observation ID is already seen");
  }
  if (seen?.sourceUrls?.some((url) => currentUrls.has(safeNormalize(url)))) {
    score = Math.min(score, 0.1);
    reasons.push("source URL is already seen");
  }
  return { score: Math.round(score * 100) / 100, duplicateOfObservationId, relatedObservationIds, reasons };
}

function safeNormalize(url: string): string {
  try { return normalizeUrl(url); } catch { return url.trim().toLowerCase(); }
}
