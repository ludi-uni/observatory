import type { EventCluster } from "@observatory/types";
import { normalizeTopic } from "./fingerprint.js";
import { tokenSimilarity } from "./changes.js";

export interface ClusterInput {
  id: string;
  title: string;
  topic: string;
  sourceUrl: string;
  observedAt: string;
}

export function clusterEvents(items: ClusterInput[], windowHours = 72): EventCluster[] {
  const clusters: EventCluster[] = [];
  for (const item of items) {
    const match = clusters.find((cluster) => {
      const hours = Math.abs(new Date(item.observedAt).getTime() - new Date(cluster.lastSeenAt).getTime()) / 3_600_000;
      return hours <= windowHours && tokenSimilarity(item.title, cluster.title) >= 0.35;
    });
    if (match) {
      match.sourceIds.push(item.id);
      match.lastSeenAt = item.observedAt > match.lastSeenAt ? item.observedAt : match.lastSeenAt;
      match.claimIds.push(item.id);
    } else {
      clusters.push({
        id: `cluster-${clusters.length + 1}`,
        title: item.title,
        normalizedTopic: normalizeTopic(item.topic),
        sourceIds: [item.id],
        claimIds: [item.id],
        firstSeenAt: item.observedAt,
        lastSeenAt: item.observedAt,
        centroidFingerprint: normalizeTopic(item.title),
      });
    }
  }
  return clusters;
}
