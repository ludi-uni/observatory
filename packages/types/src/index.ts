export const SERVICE_ERRORS = [
  "SEARCH_FAILED",
  "FETCH_FAILED",
  "EXTRACTION_FAILED",
  "TIMEOUT",
  "RATE_LIMITED",
  "PROFILE_NOT_FOUND",
  "INVALID_PROFILE",
  "BASELINE_NOT_FOUND",
  "JOB_NOT_FOUND",
  "INVALID_CONTEXT",
  "BUDGET_EXCEEDED",
  "STORE_FAILED",
] as const;

export type ServiceErrorCode = (typeof SERVICE_ERRORS)[number];

export const MCP_ERRORS = [
  "SERVICE_UNAVAILABLE",
  "OBSERVATION_FAILED",
  "TIMEOUT",
  "RATE_LIMITED",
  "INVALID_REQUEST",
  "NOT_FOUND",
] as const;

export type McpErrorCode = (typeof MCP_ERRORS)[number];

export interface ErrorResponse {
  success: false;
  error: ServiceErrorCode | McpErrorCode;
}

export interface Evidence {
  source: string;
  claim: string;
  sources?: string[];
  confidence?: number;
}

export type ObservationIntent = "answer" | "discover" | "verify" | "monitor";

export type ObservationDepth = "metadata" | "shallow" | "standard" | "deep";

export interface ObservationBudget {
  maxSources?: number;
  maxFetches?: number;
  maxDurationMs?: number;
  maxContentChars?: number;
}

export type SourceType =
  | "official"
  | "government"
  | "paper"
  | "documentation"
  | "reputable_news"
  | "social"
  | "blog"
  | "forum"
  | "unknown";

export interface SourcePolicy {
  preferDomains?: string[];
  excludeDomains?: string[];
  preferSourceTypes?: SourceType[];
  allowSocial?: boolean;
  minimumIndependentSources?: number;
  requirePrimarySource?: boolean;
}

export type FreshnessStatus = "fresh" | "stale" | "mixed" | "unknown" | "historical";

export interface FreshnessRequest {
  maxAgeSeconds?: number;
  since?: string;
  until?: string;
  requirePublishedAt?: boolean;
}

export interface FreshnessResult {
  status: FreshnessStatus;
  checkedAt: string;
  newestPublishedAt?: string;
  oldestPublishedAt?: string;
  maxAgeSeconds?: number;
  staleSourceCount: number;
  unknownDateSourceCount: number;
}

export interface ObservationContext {
  consumer?: string;
  agent?: string;
  purpose?: string;
  sessionId?: string;
  correlationId?: string;
  tags?: string[];
  externalIds?: string[];
}

export interface SeenContext {
  observationIds?: string[];
  sourceUrls?: string[];
  externalIds?: string[];
  fingerprints?: string[];
}

export interface ObservationProfile {
  name: string;
  description?: string;
  intent?: ObservationIntent;
  depth?: ObservationDepth;
  freshness?: FreshnessRequest;
  sourcePolicy?: SourcePolicy;
  budget?: ObservationBudget;
  languages?: string[];
  cacheTtlSeconds?: number;
  summarizationMode?: "brief" | "standard" | "detailed";
  contentPolicy?: ContentPolicy;
}

export interface ContentPolicy {
  maxContentChars?: number;
  allowSensitiveContent?: boolean;
}

export interface ObservationClaim {
  id: string;
  text: string;
  normalizedText?: string;
  confidence: number;
  supportCount: number;
  contradictionCount: number;
  evidenceIds: string[];
}

export type EvidenceRelation = "supports" | "contradicts" | "mentions";

export interface ObservationEvidence {
  id: string;
  claimId: string;
  sourceId: string;
  relation: EvidenceRelation;
  evidenceText?: string;
  heading?: string;
  paragraphIndex?: number;
  selector?: string;
  confidence: number;
}

export interface ObservationSource {
  id: string;
  title: string;
  url: string;
  canonicalUrl?: string;
  domain: string;
  sourceType: SourceType;
  sourceTypeReason?: string;
  publishedAt?: string;
  updatedAt?: string;
  retrievedAt: string;
  contentHash?: string;
  fetchStatus: "success" | "partial" | "failed" | "skipped";
}

export interface ObservationDiagnostic {
  stage:
    | "search"
    | "fetch"
    | "extract"
    | "classify"
    | "summarize"
    | "store"
    | "compare"
    | "cluster";
  code: string;
  message: string;
  sourceUrl?: string;
  retryable: boolean;
}

export interface ObservationExecution {
  status: "complete" | "partial" | "failed";
  startedAt: string;
  completedAt: string;
  durationMs: number;
  searchResultCount: number;
  fetchAttemptCount: number;
  fetchSuccessCount: number;
  diagnostics: ObservationDiagnostic[];
  budgetExceeded: boolean;
}

export interface NoveltyResult {
  score: number;
  duplicateOfObservationId?: string;
  relatedObservationIds: string[];
  reasons: string[];
}

export type ConsensusStatus = "supported" | "mixed" | "disputed" | "insufficient";

export interface ConsensusResult {
  status: ConsensusStatus;
  agreements: Array<{ claimId: string; supportingSourceIds: string[] }>;
  disagreements: Array<{
    normalizedSubject?: string;
    positions: Array<{
      claimId: string;
      sourceIds: string[];
      relation: "supports" | "contradicts";
    }>;
  }>;
}

export interface EventCluster {
  id: string;
  title: string;
  normalizedTopic: string;
  sourceIds: string[];
  claimIds: string[];
  firstSeenAt: string;
  lastSeenAt: string;
  centroidFingerprint?: string;
}

export interface Source {
  title: string;
  url: string;
  fetched_at?: string;
  content_hash?: string;
  extractor?: string;
  search_rank?: number;
  snippet?: string;
}

export interface ObserveRequest {
  topic: string;
  profile?: string;
  intent?: ObservationIntent;
  depth?: ObservationDepth;
  budget?: ObservationBudget;
  sourcePolicy?: SourcePolicy;
  freshness?: FreshnessRequest;
  context?: ObservationContext;
  seen?: SeenContext;
}

export interface ObserveResponse {
  topic: string;
  query: string;
  summary: string;
  confidence: number;
  cache_hit: boolean;
  source_count: number;
  sources: Source[];
  evidence: Evidence[];
  observed_at: string;
  schemaVersion?: string;
  observationId?: string;
  claims?: ObservationClaim[];
  structuredSources?: ObservationSource[];
  structuredEvidence?: ObservationEvidence[];
  freshness?: FreshnessResult;
  execution?: ObservationExecution;
  novelty?: NoveltyResult;
  consensus?: ConsensusResult;
  eventClusterId?: string;
  context?: ObservationContext;
}

export interface ObserveChangesRequest extends ObserveRequest {
  baselineObservationId?: string;
  baseline?: "latest";
  since?: string;
}

export interface ObservationChangesResult {
  changed: boolean;
  changeSummary: string;
  baselineObservationId?: string;
  currentObservationId: string;
  addedClaims: ObservationClaim[];
  removedClaims: ObservationClaim[];
  modifiedClaims: Array<{
    before: ObservationClaim;
    after: ObservationClaim;
    similarity: number;
  }>;
  unchangedClaimIds: string[];
}

export interface DiscoverRequest {
  seeds: string[];
  since?: string;
  until?: string;
  profile?: string;
  maxCandidates?: number;
  seen?: SeenContext;
  context?: ObservationContext;
}

export interface DiscoveryCandidate {
  id: string;
  topic: string;
  summary: string;
  relevance: number;
  novelty: number;
  importance: number;
  sourceCount: number;
  sourceIds: string[];
  eventClusterId?: string;
  reasons: string[];
}

export interface DiscoverResult {
  candidates: DiscoveryCandidate[];
  observedAt: string;
  execution: ObservationExecution;
}

export interface ObservationSearchRequest {
  query?: string;
  topic?: string;
  from?: string;
  to?: string;
  tags?: string[];
  purpose?: string;
  consumer?: string;
  agent?: string;
  sourceDomain?: string;
  eventClusterId?: string;
  minConfidence?: number;
  status?: "complete" | "partial" | "failed";
  limit?: number;
  cursor?: string;
}

export interface ObservationSearchItem {
  observationId: string;
  topic: string;
  summary: string;
  confidence: number;
  observedAt: string;
  sourceCount: number;
  status?: "complete" | "partial" | "failed";
  context?: ObservationContext;
}

export interface ObservationSearchResult {
  items: ObservationSearchItem[];
  nextCursor?: string;
}

export type ObservationJobStatus = "queued" | "running" | "completed" | "failed" | "cancelled";

export interface ObservationJob {
  id: string;
  status: ObservationJobStatus;
  requestType: "observe" | "observe_changes" | "discover";
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  progress?: { stage: string; completed: number; total?: number };
  error?: { code: string; message: string; retryable: boolean };
}

export interface DollObservationEnvelope<T> {
  schemaVersion: string;
  observationId?: string;
  result: T;
  context?: ObservationContext;
  freshness?: FreshnessResult;
  novelty?: NoveltyResult;
  execution: ObservationExecution;
}

export interface ObserveUrlRequest {
  url: string;
}

export interface ObserveUrlResponse {
  title: string;
  summary: string;
  content: string;
  evidence: Evidence[];
  observed_at: string;
  cache_hit: boolean;
  source_count: number;
  source: Source;
  schemaVersion?: string;
  observationId?: string;
  claims?: ObservationClaim[];
  structuredSources?: ObservationSource[];
  structuredEvidence?: ObservationEvidence[];
  freshness?: FreshnessResult;
  execution?: ObservationExecution;
  novelty?: NoveltyResult;
  consensus?: ConsensusResult;
  eventClusterId?: string;
  context?: ObservationContext;
}

export interface RecallObservationRequest {
  topic: string;
}

export interface ObservationHistoryEntry {
  summary: string;
  confidence: number;
  observed_at: string;
}

export interface RecallObservationResponse {
  history: ObservationHistoryEntry[];
}

export interface HealthResponse {
  status: "ok";
}

export const SERVICE_TO_MCP_ERROR: Record<ServiceErrorCode, McpErrorCode> = {
  SEARCH_FAILED: "OBSERVATION_FAILED",
  FETCH_FAILED: "OBSERVATION_FAILED",
  EXTRACTION_FAILED: "OBSERVATION_FAILED",
  TIMEOUT: "TIMEOUT",
  RATE_LIMITED: "RATE_LIMITED",
  PROFILE_NOT_FOUND: "INVALID_REQUEST",
  INVALID_PROFILE: "INVALID_REQUEST",
  BASELINE_NOT_FOUND: "NOT_FOUND",
  JOB_NOT_FOUND: "NOT_FOUND",
  INVALID_CONTEXT: "INVALID_REQUEST",
  BUDGET_EXCEEDED: "OBSERVATION_FAILED",
  STORE_FAILED: "OBSERVATION_FAILED",
};
