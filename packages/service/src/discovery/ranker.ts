export interface DiscoveryRankingInput {
  topic: string;
  seed: string;
  sourceCount: number;
  novelty: number;
  eventClusterId?: string;
}

export interface DiscoveryRanking {
  relevance: number;
  novelty: number;
  importance: number;
  reasons: string[];
}

export function rankDiscoveryCandidate(input: DiscoveryRankingInput): DiscoveryRanking {
  const relevance = input.topic.toLowerCase().includes(input.seed.toLowerCase()) ? 0.9 : 0.5;
  const importance = Math.min(1, 0.3 + input.sourceCount * 0.15);
  const reasons = [
    relevance >= 0.9 ? "candidate topic contains seed" : "candidate topic is related to seed result",
    `observed by ${input.sourceCount} source(s)`,
  ];
  if (input.eventClusterId) reasons.push("same event reports were clustered");
  return {
    relevance,
    novelty: Math.max(0, Math.min(1, input.novelty)),
    importance,
    reasons,
  };
}
