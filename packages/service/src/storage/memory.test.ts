import { describe, expect, it } from "vitest";
import { MemoryStorage } from "./memory.js";

describe("MemoryStorage continuous observation records", () => {
  it("returns a stable observation id and latest record", async () => {
    const storage = new MemoryStorage();
    await storage.init();
    const id = await storage.saveObservation({
      topic: "topic",
      query: "topic",
      summary: "summary",
      confidence: 0.8,
      cacheHit: false,
      sourceCount: 1,
      evidence: [],
      observedAt: new Date("2026-08-04T00:00:00Z"),
      sources: [],
    });
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect((await storage.findLatestObservation("topic"))?.id).toBe(id);
    await storage.close();
  });
});
