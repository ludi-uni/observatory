import { describe, expect, it } from "vitest";
import { createObservationPlan } from "./planner.js";

describe("observation planner", () => {
  it("uses metadata without fetch and deep with Playwright permission", () => {
    const metadata = createObservationPlan({ depth: "metadata", budget: {} });
    expect(metadata.fetchMode).toBe("none");
    expect(metadata.maxSources).toBeGreaterThan(0);
    const deep = createObservationPlan({ depth: "deep", budget: {} });
    expect(deep.fetchMode).toBe("http_then_playwright");
    expect(deep.allowPlaywright).toBe(true);
  });

  it("applies source, fetch, duration, and content budgets", () => {
    expect(
      createObservationPlan({
        depth: "standard",
        budget: { maxSources: 2, maxFetches: 1, maxDurationMs: 50, maxContentChars: 500 },
      }),
    ).toMatchObject({ maxSources: 2, maxFetches: 1, maxDurationMs: 50, maxContentChars: 500 });
  });
});
