import { describe, expect, it } from "vitest";
import { fingerprintClaim, fingerprintTopic, normalizeUrl } from "./fingerprint.js";

describe("observation fingerprints", () => {
  it("normalizes tracking parameters and URL casing", () => {
    expect(normalizeUrl("HTTPS://Example.COM/path/?utm_source=x#section")).toBe(
      "https://example.com/path",
    );
  });

  it("produces stable topic and claim fingerprints", () => {
    expect(fingerprintTopic("AI  Agents!")).toBe(fingerprintTopic("ai agents"));
    expect(fingerprintClaim("Version 2.0 is available.")).toBe(
      fingerprintClaim("version 2.0 is available"),
    );
  });
});
