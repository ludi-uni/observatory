import { describe, expect, it } from "vitest";
import type { ObservationSource } from "@observatory/types";
import { evaluateFreshness } from "./freshness.js";

const source = (publishedAt?: string): ObservationSource => ({
  id: "source-1",
  title: "Article",
  url: "https://example.com/article",
  domain: "example.com",
  sourceType: "unknown",
  publishedAt,
  retrievedAt: "2026-08-04T00:00:00.000Z",
  fetchStatus: "success",
});

describe("freshness", () => {
  it("distinguishes fresh, stale, unknown, mixed, and historical sources", () => {
    expect(
      evaluateFreshness([source("2026-08-03T00:00:00.000Z")], {
        maxAgeSeconds: 172800,
      }, new Date("2026-08-04T00:00:00.000Z")).status,
    ).toBe("fresh");
    expect(
      evaluateFreshness([source("2026-07-01T00:00:00.000Z")], {
        maxAgeSeconds: 172800,
      }, new Date("2026-08-04T00:00:00.000Z")).status,
    ).toBe("stale");
    expect(evaluateFreshness([source()], {}, new Date()).status).toBe("unknown");
    expect(
      evaluateFreshness(
        [source("2026-08-03T00:00:00.000Z"), { ...source("2026-07-01T00:00:00.000Z"), id: "source-2" }],
        { maxAgeSeconds: 172800 },
        new Date("2026-08-04T00:00:00.000Z"),
      ).status,
    ).toBe("mixed");
    expect(
      evaluateFreshness([source("2020-01-01T00:00:00.000Z")], {}, new Date("2026-08-04T00:00:00.000Z")).status,
    ).toBe("historical");
  });

  it("treats future publication dates as unknown", () => {
    expect(
      evaluateFreshness([source("2027-01-01T00:00:00.000Z")], {}, new Date("2026-08-04T00:00:00.000Z")).status,
    ).toBe("unknown");
  });
});
