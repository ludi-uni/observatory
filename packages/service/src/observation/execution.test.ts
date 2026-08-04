import { describe, expect, it } from "vitest";
import { ExecutionTracker } from "./execution.js";

describe("ExecutionTracker", () => {
  it("records counts, diagnostics, budget, and partial status", () => {
    const tracker = new ExecutionTracker(new Date("2026-08-04T00:00:00.000Z"));
    tracker.recordSearch(3);
    tracker.recordFetchAttempt();
    tracker.recordFetchSuccess();
    tracker.addDiagnostic({
      stage: "fetch",
      code: "FETCH_FAILED",
      message: "source unavailable",
      retryable: true,
    });
    tracker.markBudgetExceeded();
    const result = tracker.complete(new Date("2026-08-04T00:00:01.000Z"));
    expect(result.status).toBe("partial");
    expect(result.searchResultCount).toBe(3);
    expect(result.fetchSuccessCount).toBe(1);
    expect(result.budgetExceeded).toBe(true);
  });
});
