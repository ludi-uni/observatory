import { describe, expect, it } from "vitest";
import { extractPublicationMetadata } from "./metadata.js";

describe("publication metadata", () => {
  it("extracts canonical, published, and updated dates from HTML metadata", () => {
    const result = extractPublicationMetadata(
      `<html><head>
        <link rel="canonical" href="https://example.com/canonical">
        <meta property="article:published_time" content="2026-08-01T00:00:00Z">
        <meta property="article:modified_time" content="2026-08-02T00:00:00Z">
      </head><body><article><time datetime="2026-08-01T00:00:00Z"></time></article></body></html>`,
      new Date("2026-08-04T00:00:00Z"),
    );
    expect(result.canonicalUrl).toBe("https://example.com/canonical");
    expect(result.publishedAt).toBe("2026-08-01T00:00:00.000Z");
    expect(result.updatedAt).toBe("2026-08-02T00:00:00.000Z");
  });
});
