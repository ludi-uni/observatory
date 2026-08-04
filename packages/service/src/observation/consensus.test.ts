import { describe, expect, it } from "vitest";
import type { ObservationClaim, ObservationSource } from "@observatory/types";
import { analyzeConsensus } from "./consensus.js";

const source = (id: string): ObservationSource => ({
  id,
  title: id,
  url: `https://${id}.example/`,
  domain: `${id}.example`,
  sourceType: "unknown",
  retrievedAt: "2026-08-04T00:00:00Z",
  fetchStatus: "success",
});
const claim = (id: string, text: string, supportCount: number, contradictionCount: number): ObservationClaim => ({
  id,
  text,
  normalizedText: text.toLowerCase(),
  confidence: 0.5,
  supportCount,
  contradictionCount,
  evidenceIds: [],
});

describe("consensus", () => {
  it("represents insufficient, supported, and disputed positions", () => {
    expect(analyzeConsensus([claim("a", "A", 1, 0)], [source("one")] ).status).toBe("insufficient");
    expect(analyzeConsensus([claim("a", "A", 2, 0), claim("b", "A", 1, 0)], [source("one"), source("two")]).status).toBe("supported");
    expect(analyzeConsensus([claim("a", "A", 1, 1), claim("b", "A", 1, 1)], [source("one"), source("two")]).status).toBe("disputed");
  });
});
