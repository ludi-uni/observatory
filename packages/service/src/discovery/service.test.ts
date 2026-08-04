import { describe, expect, it } from "vitest";
import { discoverFromSearchResults } from "./service.js";

describe("discovery service", () => {
  it("consolidates same-event results and suppresses seen URLs", () => {
    const result = discoverFromSearchResults(
      [
        { seed: "AI", title: "Acme releases agent framework", url: "https://a.example/1", snippet: "Acme release" },
        { seed: "AI", title: "Acme agent framework is now available", url: "https://b.example/2", snippet: "Acme release" },
        { seed: "AI", title: "Already seen", url: "https://seen.example/3", snippet: "old" },
      ],
      { sourceUrls: ["https://seen.example/3"], fingerprints: [] },
      10,
    );
    expect(result).toHaveLength(1);
    expect(result[0]?.sourceCount).toBe(2);
    expect(result[0]?.reasons.length).toBeGreaterThan(0);
  });
});
