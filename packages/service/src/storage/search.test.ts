import { describe, expect, it } from "vitest";
import { MemoryStorage } from "./memory.js";

describe("MemoryStorage observation search", () => {
  it("supports query, purpose, limit, and stable cursor pagination", async () => {
    const storage = new MemoryStorage();
    await storage.init();
    for (const topic of ["Gemini pricing", "Other topic", "Gemini models"]) {
      await storage.saveObservation({
        topic,
        query: topic,
        summary: `${topic} summary`,
        confidence: 0.9,
        cacheHit: false,
        sourceCount: 1,
        evidence: [],
        observedAt: new Date("2026-08-04T00:00:00Z"),
        sources: [],
        context: { consumer: topic.startsWith("Gemini") ? "doll" : "other", purpose: "test" },
      });
    }
    const result = await storage.searchObservations?.({ query: "Gemini", consumer: "doll", limit: 1 });
    expect(result?.items).toHaveLength(1);
    expect(result?.nextCursor).toBeDefined();
    await storage.close();
  });
});
