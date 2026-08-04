import type { ObservationDiagnostic, ObservationExecution } from "@observatory/types";

export class ExecutionTracker {
  private searchResultCount = 0;
  private fetchAttemptCount = 0;
  private fetchSuccessCount = 0;
  private readonly diagnostics: ObservationDiagnostic[] = [];
  private budgetExceeded = false;

  constructor(private readonly startedAt: Date = new Date()) {}

  recordSearch(count: number): void {
    this.searchResultCount = Math.max(0, count);
  }

  recordFetchAttempt(): void {
    this.fetchAttemptCount += 1;
  }

  recordFetchSuccess(): void {
    this.fetchSuccessCount += 1;
  }

  addDiagnostic(diagnostic: ObservationDiagnostic): void {
    this.diagnostics.push(diagnostic);
  }

  markBudgetExceeded(): void {
    this.budgetExceeded = true;
  }

  complete(completedAt = new Date(), forcedStatus?: ObservationExecution["status"]): ObservationExecution {
    const status = forcedStatus ?? (this.diagnostics.length > 0 || this.budgetExceeded ? "partial" : "complete");
    return {
      status,
      startedAt: this.startedAt.toISOString(),
      completedAt: completedAt.toISOString(),
      durationMs: Math.max(0, completedAt.getTime() - this.startedAt.getTime()),
      searchResultCount: this.searchResultCount,
      fetchAttemptCount: this.fetchAttemptCount,
      fetchSuccessCount: this.fetchSuccessCount,
      diagnostics: [...this.diagnostics],
      budgetExceeded: this.budgetExceeded,
    };
  }
}
