import { describe, expect, it } from "vitest";
import type { ObservationClaim } from "@observatory/types";
import { compareClaims } from "./changes.js";

const claim = (id: string, text: string): ObservationClaim => ({
  id,
  text,
  normalizedText: text.toLowerCase(),
  confidence: 0.8,
  supportCount: 1,
  contradictionCount: 0,
  evidenceIds: [],
});

describe("claim changes", () => {
  it("detects added, removed, modified, numeric, and wording-only changes", () => {
    const result = compareClaims(
      [claim("old", "Version 1.0 is available."), claim("removed", "The price is 10 dollars.")],
      [claim("new", "Version 2.0 is available."), claim("same", "Version 1 is available."), claim("added", "A new API is available.")],
      "complete",
    );
    expect(result.modifiedClaims.length).toBeGreaterThanOrEqual(1);
    expect(result.modifiedClaims.some(({ after }) => after.text.includes("2.0"))).toBe(true);
    expect(result.addedClaims.map((item) => item.id)).toContain("added");
    expect(result.removedClaims.map((item) => item.id)).toContain("removed");
  });

  it("does not confidently remove claims from a partial current observation", () => {
    const result = compareClaims([claim("old", "Old claim")], [], "partial");
    expect(result.removedClaims).toHaveLength(0);
    expect(result.unchangedClaimIds).toContain("old");
  });
});
