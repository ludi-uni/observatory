import { describe, expect, it } from "vitest";
import { classifySource, filterSourceCandidate, independentSourceKey } from "./source-policy.js";

describe("source policy", () => {
  it("classifies sources with a non-authoritative reason", () => {
    const result = classifySource("https://docs.example.gov/reference", "Docs");
    expect(result.sourceType).toBe("government");
    expect(result.reason).toContain("government");
  });

  it("excludes domains and disallowed social sources", () => {
    expect(
      filterSourceCandidate("https://social.example.com/post", {
        excludeDomains: ["example.com"],
      }).allowed,
    ).toBe(false);
    expect(
      filterSourceCandidate("https://x.com/post", { allowSocial: false }).allowed,
    ).toBe(false);
  });

  it("does not count subdomains as independent operators", () => {
    expect(independentSourceKey("https://docs.example.com/a")).toBe(
      independentSourceKey("https://www.example.com/b"),
    );
  });
});
