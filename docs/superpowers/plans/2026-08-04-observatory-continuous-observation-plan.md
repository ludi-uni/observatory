# Observatory Continuous Observation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend Observatory into a continuously usable observation layer while preserving the existing `/v1/observe`, `/v1/observe-url`, `/v1/observation`, `/health`, and three MCP tool contracts.

**Architecture:** Add shared contracts first, then route all observations through a planner and execution metadata model. Keep deterministic rule-based implementations for claims, freshness, novelty, clustering, consensus, and discovery; expose provider interfaces for later replacement. Store new searchable entities in PostgreSQL while preserving legacy JSONB and memory storage behavior.

**Tech Stack:** TypeScript ESM, Node 20+, Hono, Vitest, Zod, PostgreSQL/pg, MCP SDK 1.12.x, Readability, HTTP Fetch, Playwright, Docker Compose.

## Global Constraints

- Existing minimum input `{ "topic": "..." }` remains valid.
- Existing response fields `summary`, `confidence`, `sources`, `evidence`, `observed_at`, `content`, `history`, `cache_hit`, and `source_count` remain available.
- Observatory must not implement DOLL personality, final interest decisions, memory writes, posting, conversation management, or scheduler management.
- No external embedding service or LLM is required for baseline behavior.
- Existing SSRF, redirect, body-size, timeout, rate-limit, concurrency, and Bearer-auth protections must not regress.
- Every task must pass its closest tests before broader checks and end in a reviewable commit.

---

### Task 1: Repository task state and shared observation contracts

**Files:**

- Create: `.codex/tasks/continuous-observation.md`
- Modify: `packages/types/src/index.ts`
- Test: `packages/types/src/index.test.ts`

**Interfaces:**

- Produces `ObservationIntent`, `ObservationDepth`, `ObservationBudget`, `ObservationProfile`, `SourcePolicy`, `FreshnessRequest`, `ObservationContext`, `SeenContext`, `ObservationClaim`, `ObservationSource`, `ObservationEvidence`, `ObservationDiagnostic`, `ObservationExecution`, `FreshnessResult`, `NoveltyResult`, `ConsensusResult`, `ObserveChangesRequest`, `DiscoverRequest`, `ObservationSearchRequest`, `ObservationJob`, and `DollObservationEnvelope`.
- Keeps legacy `ObserveRequest`, `ObserveResponse`, `Evidence`, `Source`, and error unions assignable for callers that only send `topic`.

- [ ] Write type-level/runtime tests for legacy request acceptance, enum literals, optional fields, and `schemaVersion` envelope.
- [ ] Run `pnpm --filter @observatory/types typecheck`; expected initial failure because new types do not exist.
- [ ] Add types without changing old property names; add new error codes (`PROFILE_NOT_FOUND`, `INVALID_PROFILE`, `BASELINE_NOT_FOUND`, `JOB_NOT_FOUND`, `INVALID_CONTEXT`, `BUDGET_EXCEEDED`, `STORE_FAILED`).
- [ ] Run type tests and `pnpm --filter @observatory/types build`.
- [ ] Commit `feat(types): add continuous observation contracts`.

### Task 2: Configuration, profiles, context safety, and URL/fingerprint utilities

**Files:**

- Create: `packages/service/src/profile/types.ts`
- Create: `packages/service/src/profile/registry.ts`
- Create: `packages/service/src/profile/defaults.ts`
- Create: `config/observation-profiles.yaml`
- Create: `packages/service/src/observation/fingerprint.ts`
- Create: `packages/service/src/security/context-policy.ts`
- Modify: `packages/service/src/config.ts`
- Test: `packages/service/src/profile/registry.test.ts`
- Test: `packages/service/src/observation/fingerprint.test.ts`
- Test: `packages/service/src/security/context-policy.test.ts`

**Interfaces:**

- `ProfileRegistry.load(path): Promise<void>` and `resolve(name): ObservationProfile`.
- `mergeObservationOptions(profile, request): ResolvedObservationOptions`.
- `normalizeUrl(url): string`, `normalizeTopic(topic): string`, `fingerprintClaim(text): string`, `fingerprintTopic(topic): string`.
- `assertSafeObservationContext(context): ObservationContext`.

- [ ] Add failing tests for default profile, unknown profile, override precedence, malformed profile, context secret rejection, URL normalization, and stable fingerprints.
- [ ] Run focused Vitest; expected failures identify missing registry/policy behavior.
- [ ] Implement startup-loaded YAML/JSON profile parsing with strict validation, bounded context fields, and default environment values.
- [ ] Add profile-related environment variables without removing current names.
- [ ] Run profile/fingerprint/context tests and service typecheck.
- [ ] Commit `feat(service): add observation profiles and safe context contracts`.

### Task 3: Freshness, source policy, metadata, and provider planning

**Files:**

- Create: `packages/service/src/observation/source-policy.ts`
- Create: `packages/service/src/observation/freshness.ts`
- Create: `packages/service/src/observation/metadata.ts`
- Create: `packages/service/src/observation/planner.ts`
- Modify: `packages/service/src/providers/fetch/types.ts`
- Modify: `packages/service/src/providers/fetch/http.ts`
- Modify: `packages/service/src/providers/fetch/playwright.ts`
- Modify: `packages/service/src/extractor/readability.ts`
- Test: `packages/service/src/observation/source-policy.test.ts`
- Test: `packages/service/src/observation/freshness.test.ts`
- Test: `packages/service/src/observation/planner.test.ts`

**Interfaces:**

- `classifySource(url, metadata): SourceClassification`.
- `filterSourceCandidate(candidate, policy): PolicyDecision`.
- `extractPublicationMetadata(html, retrievedAt): PublicationMetadata`.
- `evaluateFreshness(sources, request, now): FreshnessResult`.
- `createObservationPlan(options): ObservationPlan`.
- `FetchProvider.fetch(url, options?): Promise<FetchedPage>` retains the existing call shape.

- [ ] Add failing tests for official/government/paper/social classification, excluded domains, independent source grouping, metadata/JSON-LD/OpenGraph/article dates, stale/fresh/mixed/unknown/historical, future dates, cache hit freshness, and each depth.
- [ ] Implement source policy filtering before fetch and a second check immediately before fetch; preserve SSRF assertions and redirect revalidation.
- [ ] Implement date extraction without treating search result dates as published dates; expose extraction provenance.
- [ ] Implement planner budgets and HTTP/Playwright selection with configurable shallow fallback.
- [ ] Run focused tests, existing URL policy tests, and service typecheck.
- [ ] Commit `feat(service): add source policy freshness and observation planning`.

### Task 4: Structured claims/evidence and partial execution diagnostics

**Files:**

- Create: `packages/service/src/observation/claims.ts`
- Create: `packages/service/src/observation/diagnostics.ts`
- Create: `packages/service/src/observation/execution.ts`
- Modify: `packages/service/src/summarizer/types.ts`
- Modify: `packages/service/src/summarizer/rule-based.ts`
- Modify: `packages/service/src/engine.ts`
- Test: `packages/service/src/observation/claims.test.ts`
- Test: `packages/service/src/observation/execution.test.ts`
- Modify: `packages/service/src/app.test.ts`

**Interfaces:**

- `extractClaims(articles): ObservationClaim[]`.
- `linkEvidence(claims, sources, maxChars): ObservationEvidence[]`.
- `toLegacyEvidence(evidence, sources): Evidence[]`.
- `ExecutionTracker` with stage counters and `complete(status)`.

- [ ] Add failing tests for supports/contradicts/mentions, position metadata, source ID validation, evidence length limits, fetch/extract/summarize/budget partial failures, retryability, and legacy evidence conversion.
- [ ] Implement deterministic claim/evidence extraction around existing rule-based summaries; catch individual source failures and preserve successful sources.
- [ ] Extend topic and URL responses with schemaVersion, structured fields, freshness, execution, and optional diagnostics while preserving legacy fields.
- [ ] Make storage failure produce a diagnostic and partial response where a result exists.
- [ ] Run focused tests, all Service tests, typecheck, and build.
- [ ] Commit `feat(service): return structured claims and partial execution results`.

### Task 5: Migration runner and storage model

**Files:**

- Create: `packages/service/src/storage/migrations/001_continuous_observation.sql`
- Create: `packages/service/src/storage/migrations.ts`
- Modify: `packages/service/src/storage/types.ts`
- Modify: `packages/service/src/storage/memory.ts`
- Modify: `packages/service/src/storage/postgres.ts`
- Modify: `deploy/init.sql`
- Test: `packages/service/src/storage/migrations.test.ts`
- Test: `packages/service/src/storage/memory.test.ts`
- Modify: `packages/service/src/storage/postgres.test.ts`

**Interfaces:**

- `Storage.saveObservation(input): Promise<StoredObservation>` returns an observation ID.
- `Storage.getObservation(id)`, `findLatestObservation(topic)`, `searchObservations(request)`, `saveDiff(diff)`, and context-aware recall methods.
- `runMigrations(pool): Promise<void>` uses the same migration SQL for local and OCI.

- [ ] Add migration tests for empty DB, legacy columns/tables, idempotent rerun, timestamptz, indexes, and JSONB object serialization.
- [ ] Add tables/columns for claims, evidence, contexts, clusters, memberships, diffs, jobs, normalized topic/URL/fingerprints, and execution metadata; preserve old evidence JSONB.
- [ ] Implement MemoryStorage parity for tests and local no-DB execution.
- [ ] Update PostgresStorage to parameterized queries, one JSONB serialization boundary, stable cursor search, and observation IDs.
- [ ] Run storage tests and a local migration SQL parse check.
- [ ] Commit `feat(storage): add continuous observation persistence and migrations`.

### Task 6: Observe engine depth/budget/profile integration

**Files:**

- Modify: `packages/service/src/engine.ts`
- Modify: `packages/service/src/bootstrap.ts`
- Modify: `packages/service/src/app.ts`
- Modify: `packages/service/src/config.ts`
- Test: `packages/service/src/engine.test.ts`
- Modify: `packages/service/src/app.test.ts`

**Interfaces:**

- `ObservationEngine.observeTopic(request): Promise<ObserveResponse>` accepts legacy and extended requests.
- `ObservationEngine.observeUrl(request): Promise<ObserveUrlResponse>` keeps legacy URL behavior and returns structured metadata.
- `ObservationEngine.recallObservation(topic)` remains unchanged at the API boundary.

- [ ] Add failing tests for legacy observe, profile observe, metadata no-fetch, shallow HTTP, deep provider selection, maxSources/maxFetches/maxContentChars/maxDurationMs, duplicate URL suppression, and cache-hit freshness.
- [ ] Integrate profile resolution, plan, source policy, provider choice, execution tracker, structured summary, and storage.
- [ ] Keep search failure as failed; represent individual source failures and budget limits as partial.
- [ ] Add correlation ID propagation and structured operational log fields without content logging.
- [ ] Run engine/app tests, existing compatibility tests, all Service tests, typecheck, lint, build.
- [ ] Commit `feat(service): support profiled staged observations`.

### Task 7: Consensus, change detection, novelty, and event clustering

**Files:**

- Create: `packages/service/src/observation/consensus.ts`
- Create: `packages/service/src/observation/changes.ts`
- Create: `packages/service/src/observation/novelty.ts`
- Create: `packages/service/src/observation/clustering.ts`
- Modify: `packages/service/src/engine.ts`
- Test: `packages/service/src/observation/consensus.test.ts`
- Test: `packages/service/src/observation/changes.test.ts`
- Test: `packages/service/src/observation/novelty.test.ts`
- Test: `packages/service/src/observation/clustering.test.ts`

**Interfaces:**

- `compareClaims(before, after, executionStatus): ObservationChangesResult`.
- `calculateNovelty(current, seen, history): NoveltyResult`.
- `clusterEvents(items, window): EventCluster[]`.
- `analyzeConsensus(claims, sources): ConsensusResult`.
- `ObservationEngine.observeChanges(request): Promise<ObservationChangesResult & observation envelope>`.

- [ ] Add failing tests for added/removed/modified/unchanged claims, numeric/version/date changes, normalized wording, missing baseline, partial deletion suppression, duplicate URL/canonical/hash/title cases, related event vs duplicate, unrelated similar titles, cluster merge reasons, and consensus states.
- [ ] Implement pure normalized/token/Jaccard comparison; preserve removed-vs-fetch-failed distinction.
- [ ] Add engine baseline lookup by explicit ID or latest normalized topic, save current observation before diff, and persist diff best-effort.
- [ ] Add event cluster IDs to observations, discovery inputs, and novelty reasons.
- [ ] Run focused tests and Service suite.
- [ ] Commit `feat(service): add changes novelty clustering and consensus`.

### Task 8: Discovery and advanced observation search

**Files:**

- Create: `packages/service/src/discovery/ranker.ts`
- Create: `packages/service/src/discovery/service.ts`
- Modify: `packages/service/src/storage/types.ts`
- Modify: `packages/service/src/storage/memory.ts`
- Modify: `packages/service/src/storage/postgres.ts`
- Modify: `packages/service/src/engine.ts`
- Modify: `packages/service/src/app.ts`
- Test: `packages/service/src/discovery/service.test.ts`
- Test: `packages/service/src/observation-search.test.ts`

**Interfaces:**

- `ObservationEngine.discover(request): Promise<DiscoverResult>`.
- `ObservationEngine.searchObservations(request): Promise<ObservationSearchResult>`.
- `DiscoveryRanker.rank(candidate, seen): DiscoveryCandidate`.

- [ ] Add failing tests for multiple seeds, event consolidation, seen suppression, empty results, budget diagnostics, score reasons, query/date/tag/purpose/consumer/agent/domain/cluster/status filters, cursor pagination, limit cap, and SQL-injection-like values.
- [ ] Implement shallow-by-default discovery using search candidates and deterministic clustering/ranking; never infer DOLL interest.
- [ ] Implement parameterized PostgreSQL full-text/filters and MemoryStorage equivalent with stable ordering and bounded results.
- [ ] Add `/v1/discover` and `/v1/observations/search`, keeping `GET /v1/observation` as compatibility wrapper.
- [ ] Run focused tests, all Service tests, typecheck, lint, and build.
- [ ] Commit `feat(service): add discovery and advanced observation search`.

### Task 9: PostgreSQL asynchronous jobs

**Files:**

- Create: `packages/service/src/jobs/types.ts`
- Create: `packages/service/src/jobs/store.ts`
- Create: `packages/service/src/jobs/worker.ts`
- Modify: `packages/service/src/storage/types.ts`
- Modify: `packages/service/src/storage/memory.ts`
- Modify: `packages/service/src/storage/postgres.ts`
- Modify: `packages/service/src/app.ts`
- Modify: `packages/service/src/config.ts`
- Test: `packages/service/src/jobs/worker.test.ts`
- Test: `packages/service/src/jobs/api.test.ts`

**Interfaces:**

- `JobStore.enqueue`, `get`, `claimNext`, `updateProgress`, `complete`, `fail`, `cancel`, `recoverStale`.
- `ObservationJobWorker.start()` and `stop()`.
- `POST /v1/observation-jobs`, `GET /v1/observation-jobs/:id`, `GET /v1/observation-jobs/:id/result`, `DELETE /v1/observation-jobs/:id`.

- [ ] Add failing tests for queued→running→completed, failed, best-effort cancel, stale recovery, retention, concurrency, duplicate execution prevention, and unauthorized job access.
- [ ] Implement PostgreSQL row-lock claiming, lease timestamps, configured retention, polling, and process restart recovery; use the same engine methods as synchronous APIs.
- [ ] Apply existing Bearer/rate/concurrency controls and avoid returning secrets or raw stack traces.
- [ ] Keep worker disabled/enabled by configuration and make MemoryStorage deterministic for unit tests.
- [ ] Run job tests, Service suite, typecheck, lint, build.
- [ ] Commit `feat(service): add asynchronous observation jobs`.

### Task 10: MCP tools and transport compatibility

**Files:**

- Modify: `packages/mcp-server/src/client/observation-service.ts`
- Modify: `packages/mcp-server/src/index.ts`
- Modify: `packages/mcp-server/src/config.ts`
- Create: `packages/mcp-server/src/schemas.ts`
- Test: `packages/mcp-server/src/index.test.ts`
- Test: `packages/mcp-server/src/client/observation-service.test.ts`

**Interfaces:**

- Add client methods for `observeChanges`, `discover`, `searchObservations`, `startObservationJob`, `getObservationJob`, and `cancelObservationJob`.
- Register exactly `observe`, `observe_url`, `recall_observation`, `observe_changes`, `discover`, `search_observations`, `start_observation_job`, `get_observation_job`, `cancel_observation_job`.

- [ ] Add failing tests for legacy inputs, new Zod schemas, safe errors/isError, text JSON compatibility, schemaVersion/correlationId, stdio tool listing/call, Streamable HTTP session, and Bearer rejection.
- [ ] Implement shared Zod schemas and client paths; preserve current error mapping and timeout behavior.
- [ ] Add `structuredContent` only if current SDK types and integration test support it; always retain text JSON.
- [ ] Run MCP tests, both package typechecks, root build, and transport smoke tests.
- [ ] Commit `feat(mcp): expose continuous observation tools`.

### Task 11: Compose, OCI, security, OpenAPI, and user documentation

**Files:**

- Modify: `.env.example`
- Modify: `.env.oci.example`
- Modify: `docker-compose.yml`
- Modify: `infra/oci/docker-compose.observatory.yml`
- Modify: `deploy/init.sql`
- Modify: `README.md`
- Modify: `README.en.md`
- Modify: `docs/仕様.md`
- Modify: `docs/openapi.yaml`
- Modify: `docs/observatory-mcp.md`
- Modify: `docs/observation-service.md`
- Modify: `SECURITY.md`

- [ ] Add documentation tests/grep checks for required endpoints, tools, environment variables, examples, migration instructions, DOLL flow, error codes, depth costs, and security restrictions.
- [ ] Add only required environment variables (`OBSERVATORY_DEFAULT_PROFILE`, profiles path, job worker/poll/retention/stale timeout, evidence/search limits, HTTP/Playwright flags) using existing naming conventions.
- [ ] Mount profile/migration assets without new unnecessary ports; preserve OCI `doll_runtime` network.
- [ ] Document production API key requirement, context restrictions, partial results, migration/restart behavior, and current HTTP MCP reality.
- [ ] Update OpenAPI schemas for legacy and new endpoints.
- [ ] Run `docker compose config` and OCI compose config with safe example values; run lint/prettier.
- [ ] Commit `docs: document continuous observation and operations`.

### Task 12: End-to-end compatibility and final verification

**Files:**

- Modify/create: `packages/service/src/e2e-compatibility.test.ts`
- Modify/create: `packages/mcp-server/src/e2e-transport.test.ts`
- Modify: `.codex/tasks/continuous-observation.md`

- [ ] Add explicit integration coverage for old observe/observe_url/recall, existing fields, health, Bearer rejection, profile observe, observe_changes, discover, search, job lifecycle, PostgreSQL persistence across restart, and MCP Streamable HTTP.
- [ ] Run closest tests, then `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`.
- [ ] Run `docker compose config`, `docker compose build`, `docker compose up -d`, health/MCP/API smoke tests, PostgreSQL restart history check, and job consistency after container restart when Docker is available.
- [ ] Record exact command results and limitations in task state; inspect `git diff`, secrets, public interfaces, and migration idempotence.
- [ ] Commit `test: add continuous observation compatibility coverage` only after all required checks pass.

## Completion checklist

- [ ] All existing APIs and MCP tools continue to accept legacy minimum inputs.
- [ ] New endpoints/tools, shared types, profiles, freshness, structured claims/evidence, diagnostics, changes, novelty, discovery, clustering, consensus, search, and jobs are implemented and tested.
- [ ] No DOLL personality or memory-write logic exists in Observatory.
- [ ] Migrations preserve existing data and are shared by local/OCI.
- [ ] Security controls are preserved and documented.
- [ ] Final command output is recorded; no unrun integration is reported as passing.
