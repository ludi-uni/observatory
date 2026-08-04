import { describe, expect, it } from "vitest";
import { MemoryJobStore } from "./store.js";

describe("MemoryJobStore", () => {
  it("supports lifecycle, duplicate claim prevention, cancellation, and stale recovery", async () => {
    const store = new MemoryJobStore();
    const job = await store.enqueue("observe", { topic: "topic" });
    expect(job.status).toBe("queued");
    const claimed = await store.claimNext();
    expect(claimed?.id).toBe(job.id);
    expect(await store.claimNext()).toBeNull();
    await store.updateProgress(job.id, { stage: "fetch", completed: 1 });
    await store.complete(job.id, { summary: "done" });
    expect((await store.get(job.id))?.status).toBe("completed");
    const cancelled = await store.enqueue("discover", { seeds: ["AI"] });
    expect(await store.cancel(cancelled.id)).toBe(true);
    expect((await store.get(cancelled.id))?.status).toBe("cancelled");
    const stale = await store.enqueue("observe", { topic: "stale" });
    await store.claimNext();
    expect(await store.recoverStale(new Date(Date.now() + 301_000))).toBe(1);
    expect((await store.get(stale.id))?.status).toBe("failed");
  });
});
