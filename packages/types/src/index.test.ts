import type {
  DollObservationEnvelope,
  ObservationBudget,
  ObservationDepth,
  ObservationIntent,
  ObserveRequest,
} from "./index.js";

const legacyRequest: ObserveRequest = { topic: "software library changes" };
const extendedRequest: ObserveRequest = {
  ...legacyRequest,
  profile: "default",
  intent: "answer",
  depth: "standard",
  budget: { maxSources: 5 },
};

const intent: ObservationIntent = "discover";
const depth: ObservationDepth = "deep";
const budget: ObservationBudget = { maxFetches: 4, maxDurationMs: 20_000 };
const envelope: DollObservationEnvelope<{ summary: string }> = {
  schemaVersion: "1.1",
  result: { summary: "ok" },
  execution: {
    status: "complete",
    startedAt: "2026-08-04T00:00:00.000Z",
    completedAt: "2026-08-04T00:00:01.000Z",
    durationMs: 1000,
    searchResultCount: 1,
    fetchAttemptCount: 1,
    fetchSuccessCount: 1,
    diagnostics: [],
    budgetExceeded: false,
  },
};

void extendedRequest;
void intent;
void depth;
void budget;
void envelope;
