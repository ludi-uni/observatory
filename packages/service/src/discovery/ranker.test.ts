import { describe, expect, it } from "vitest";
import { rankDiscoveryCandidate } from "./ranker.js";

describe("discovery ranking", () => {
  it("returns bounded scores and reasons without making an interest decision", () => {
    const result = rankDiscoveryCandidate({
      topic: "AI agents",
      seed: "AI",
      sourceCount: 3,
      novelty: 0.8,
      eventClusterId: "cluster-1",
    });
    expect(result.relevance).toBeGreaterThan(0);
    expect(result.importance).toBeLessThanOrEqual(1);
    expect(result.reasons.length).toBeGreaterThan(0);
  });
});
