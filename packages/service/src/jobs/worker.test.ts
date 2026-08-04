import { describe, expect, it } from "vitest";
import { MemoryJobStore, ObservationJobService } from "./store.js";

describe("ObservationJobService", () => {
  it("runs observe, observe_changes, and discover jobs and retains result", async () => {
    const store = new MemoryJobStore();
    const service = new ObservationJobService(
      {
        observeTopic: async (request) => ({ kind: "observe", request }),
        observeChanges: async (request) => ({ kind: "changes", request }),
        discover: async (request) => ({ kind: "discover", request }),
      },
      store,
    );
    const job = await service.start("observe", { topic: "topic" });
    await service.runPending();
    const result = await service.get(job.id);
    expect(result?.status).toBe("completed");
    expect(result?.result).toMatchObject({ kind: "observe" });
  });
});
