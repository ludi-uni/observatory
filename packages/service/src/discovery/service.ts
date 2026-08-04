import type { DiscoveryCandidate, SeenContext } from "@observatory/types";
import { clusterEvents } from "../observation/clustering.js";
import { calculateNovelty } from "../observation/novelty.js";
import { rankDiscoveryCandidate } from "./ranker.js";

export interface DiscoverySearchItem {
  seed: string;
  title: string;
  url: string;
  snippet?: string;
}

export function discoverFromSearchResults(
  results: DiscoverySearchItem[],
  seen: SeenContext | undefined,
  maxCandidates: number,
): DiscoveryCandidate[] {
  const filtered = results.filter((item) => !(seen?.sourceUrls ?? []).includes(item.url));
  const clusters = clusterEvents(
    filtered.map((item, index) => ({
      id: `candidate-${index + 1}`,
      title: item.title,
      topic: item.title,
      sourceUrl: item.url,
      observedAt: new Date().toISOString(),
    })),
  );
  return clusters.slice(0, maxCandidates).map((cluster, index) => {
    const members = filtered.filter((item) => cluster.sourceIds.includes(`candidate-${filtered.indexOf(item) + 1}`));
    const first = members[0] ?? filtered[index];
    const novelty = calculateNovelty(
      {
        observationId: cluster.id,
        topic: first?.title ?? cluster.title,
        sourceUrls: members.map((item) => item.url),
        contentHashes: [],
        claimFingerprints: [],
        title: cluster.title,
        eventClusterId: cluster.id,
      },
      [],
      seen,
    ).score;
    const ranking = rankDiscoveryCandidate({
      topic: first?.title ?? cluster.title,
      seed: first?.seed ?? "",
      sourceCount: members.length,
      novelty,
      eventClusterId: cluster.id,
    });
    return {
      id: cluster.id,
      topic: first?.title ?? cluster.title,
      summary: members.map((item) => item.snippet || item.title).slice(0, 3).join(" "),
      ...ranking,
      sourceCount: members.length,
      sourceIds: members.map((item) => item.url),
      eventClusterId: cluster.id,
    };
  });
}
