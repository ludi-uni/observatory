import type { ObservationBudget, ObservationDepth } from "@observatory/types";

export interface ObservationPlan {
  depth: ObservationDepth;
  fetchMode: "none" | "http" | "http_then_playwright";
  allowPlaywright: boolean;
  maxSources: number;
  maxFetches: number;
  maxDurationMs: number;
  maxContentChars: number;
  preferReadability: boolean;
}

export function createObservationPlan(input: {
  depth: ObservationDepth;
  budget: ObservationBudget;
  shallowPlaywrightFallback?: boolean;
}): ObservationPlan {
  const defaults = {
    metadata: { maxSources: 10, maxFetches: 0, maxDurationMs: 10_000, maxContentChars: 0 },
    shallow: { maxSources: 5, maxFetches: 3, maxDurationMs: 20_000, maxContentChars: 80_000 },
    standard: { maxSources: 5, maxFetches: 5, maxDurationMs: 30_000, maxContentChars: 200_000 },
    deep: { maxSources: 10, maxFetches: 10, maxDurationMs: 60_000, maxContentChars: 500_000 },
  }[input.depth];
  return {
    depth: input.depth,
    fetchMode:
      input.depth === "metadata"
        ? "none"
        : input.depth === "shallow" && input.shallowPlaywrightFallback === false
          ? "http"
          : "http_then_playwright",
    allowPlaywright: input.depth === "deep" || input.shallowPlaywrightFallback === true,
    maxSources: input.budget.maxSources ?? defaults.maxSources,
    maxFetches: input.budget.maxFetches ?? defaults.maxFetches,
    maxDurationMs: input.budget.maxDurationMs ?? defaults.maxDurationMs,
    maxContentChars: input.budget.maxContentChars ?? defaults.maxContentChars,
    preferReadability: input.depth !== "metadata",
  };
}
