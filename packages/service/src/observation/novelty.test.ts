import { describe, expect, it } from "vitest";
import { calculateNovelty } from "./novelty.js";

describe("novelty", () => {
  it("detects duplicate URLs and related same-event content with reasons", () => {
    const result = calculateNovelty(
      {
        observationId: "current",
        topic: "release news",
        sourceUrls: ["https://example.com/article?utm_source=x"],
        contentHashes: ["hash-1"],
        claimFingerprints: ["claim-1"],
        title: "Release news",
        eventClusterId: "cluster-1",
      },
      [
        {
          observationId: "old",
          topic: "release news",
          sourceUrls: ["https://example.com/article"],
          contentHashes: ["hash-1"],
          claimFingerprints: ["claim-1"],
          title: "Release news",
          eventClusterId: "cluster-1",
        },
      ],
    );
    expect(result.duplicateOfObservationId).toBe("old");
    expect(result.score).toBeLessThan(0.2);
    expect(result.reasons.length).toBeGreaterThan(0);
  });
});
