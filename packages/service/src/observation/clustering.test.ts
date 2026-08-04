import { describe, expect, it } from "vitest";
import { clusterEvents } from "./clustering.js";

describe("event clustering", () => {
  it("groups related reports but keeps unrelated titles apart", () => {
    const clusters = clusterEvents([
      { id: "a", title: "Acme releases version 2", topic: "Acme release", sourceUrl: "https://a.example/1", observedAt: "2026-08-04T00:00:00Z" },
      { id: "b", title: "Acme version 2 now available", topic: "Acme release update", sourceUrl: "https://b.example/2", observedAt: "2026-08-04T01:00:00Z" },
      { id: "c", title: "Weather forecast for Tokyo", topic: "weather", sourceUrl: "https://c.example/3", observedAt: "2026-08-04T01:00:00Z" },
    ]);
    expect(clusters).toHaveLength(2);
    expect(clusters.find((cluster) => cluster.sourceIds.includes("a"))?.sourceIds).toEqual(["a", "b"]);
  });
});
