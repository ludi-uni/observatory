import { describe, expect, it } from "vitest";
import { ObservationError } from "../errors.js";
import { extractClaims, linkEvidence, toLegacyEvidence } from "./claims.js";

const source = { id: "source-1", url: "https://example.com", title: "Example" };

describe("structured claims and evidence", () => {
  it("creates claims and supports multiple evidence relations", () => {
    const claims = extractClaims([{ ...source, content: "The release supports WebGPU. Another detail." }]);
    const evidence = linkEvidence(
      claims,
      [
        { ...source, sourceId: source.id, relation: "supports", evidenceText: "The release supports WebGPU." },
        { ...source, sourceId: source.id, relation: "mentions", evidenceText: "Another detail." },
      ],
      20,
      new Set([source.id]),
    );
    expect(claims).toHaveLength(2);
    expect(evidence).toHaveLength(2);
    expect(evidence[0]?.relation).toBe("supports");
    expect(evidence[0]?.evidenceText?.length).toBeLessThanOrEqual(20);
    expect(toLegacyEvidence(evidence, [source])).toHaveLength(2);
  });

  it("rejects evidence that references an unknown source or claim", () => {
    const claims = extractClaims([{ ...source, content: "A claim." }]);
    expect(() =>
      linkEvidence(
        claims,
        [{ ...source, sourceId: "missing", relation: "contradicts" }],
        100,
        new Set([source.id]),
      ),
    ).toThrowError(ObservationError);
  });
});
