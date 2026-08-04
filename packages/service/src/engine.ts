import type {
  ObserveRequest,
  ObserveResponse,
  ObserveChangesRequest,
  ObservationChangesResult,
  DiscoverRequest,
  DiscoverResult,
  ObservationSearchRequest,
  ObservationSearchResult,
  ObserveUrlRequest,
  ObserveUrlResponse,
  RecallObservationResponse,
} from "@observatory/types";
import type { ServiceConfig } from "./config.js";
import type { ContentExtractor } from "./extractor/types.js";
import { ObservationError } from "./errors.js";
import { extractClaims, linkEvidence } from "./observation/claims.js";
import { ExecutionTracker } from "./observation/execution.js";
import { evaluateFreshness } from "./observation/freshness.js";
import { createObservationPlan } from "./observation/planner.js";
import { compareClaims } from "./observation/changes.js";
import { filterSourceCandidate } from "./observation/source-policy.js";
import { assertSafeObservationContext } from "./security/context-policy.js";
import { ProfileRegistry, mergeObservationOptions } from "./profile/registry.js";
import { discoverFromSearchResults } from "./discovery/service.js";
import type { FetchProvider } from "./providers/fetch/types.js";
import type { SearchProvider } from "./providers/search/types.js";
import { assertFetchableUrl } from "./security/url-policy.js";
import type { Summarizer } from "./summarizer/types.js";
import { hashContent } from "./storage/memory.js";
import type { Storage, StoredSource } from "./storage/types.js";
import { runWithConcurrency } from "./utils/concurrency.js";

export interface ObservationEngineDeps {
  config: ServiceConfig;
  storage: Storage;
  searchProvider?: SearchProvider;
  fetchProvider: FetchProvider;
  extractor: ContentExtractor;
  summarizer: Summarizer;
  profileRegistry?: ProfileRegistry;
}

interface FetchedArticle {
  title: string;
  content: string;
  contentHash: string;
  fetchedAt: Date;
  cacheHit: boolean;
}

export class ObservationEngine {
  constructor(private readonly deps: ObservationEngineDeps) {}

  async observeTopic(request: ObserveRequest): Promise<ObserveResponse> {
    const topic = request.topic.trim();
    if (!this.deps.searchProvider) {
      throw new ObservationError("SEARCH_FAILED");
    }

    const tracker = new ExecutionTracker();
    assertSafeObservationContext(request.context);
    const profile = this.deps.profileRegistry?.resolve(request.profile ?? this.deps.config.defaultProfile)
      ?? new ProfileRegistry().resolve("default");
    const options = mergeObservationOptions(profile, request);
    const plan = createObservationPlan({
      depth: options.depth,
      budget: options.budget,
      shallowPlaywrightFallback: this.deps.config.shallowPlaywrightFallback,
    });
    const searchResults = await this.deps.searchProvider.search(
      topic,
      Math.min(this.deps.config.searchResultLimit, plan.maxSources),
    );
    tracker.recordSearch(searchResults.length);

    const policyResults = searchResults
      .map((result) => ({ result, decision: filterSourceCandidate(result.url, options.sourcePolicy) }))
      .filter(({ decision }) => decision.allowed);

    if (plan.depth === "metadata") {
      const observedAt = new Date();
      const structuredSources = policyResults.map(({ result }, index) => ({
        id: `source-${index + 1}`,
        title: result.title,
        url: result.url,
        domain: new URL(result.url).hostname,
        sourceType: filterSourceCandidate(result.url, options.sourcePolicy).classification.sourceType,
        sourceTypeReason: filterSourceCandidate(result.url, options.sourcePolicy).classification.reason,
        retrievedAt: observedAt.toISOString(),
        fetchStatus: "skipped" as const,
      }));
      const response: ObserveResponse = {
        topic,
        query: topic,
        summary: `「${topic}」の検索結果メタデータのみを観測しました。本文は取得していません。`,
        confidence: 0.2,
        cache_hit: false,
        source_count: structuredSources.length,
        sources: policyResults.map(({ result }) => ({ title: result.title, url: result.url, snippet: result.snippet })),
        evidence: [],
        observed_at: observedAt.toISOString(),
        schemaVersion: "1.1",
        claims: [],
        structuredSources,
        structuredEvidence: [],
        freshness: evaluateFreshness(structuredSources, options.freshness, observedAt),
        execution: tracker.complete(observedAt),
        context: request.context,
      };
      response.observationId = await this.deps.storage.saveObservation({
        topic,
        query: topic,
        summary: response.summary,
        confidence: response.confidence,
        cacheHit: response.cache_hit,
        sourceCount: response.source_count,
        evidence: response.evidence,
        observedAt,
        sources: [],
        claims: response.claims,
        structuredEvidence: response.structuredEvidence,
        execution: response.execution,
        context: request.context,
      });
      return response;
    }

    const articles: StoredSource[] = [];
    const fetchResults = policyResults.slice(0, plan.maxFetches);
    if (fetchResults.length < policyResults.length) tracker.markBudgetExceeded();
    const attemptedCount = fetchResults.length;

    await runWithConcurrency(fetchResults, this.deps.config.fetchConcurrency, async ({ result }) => {
      try {
        assertFetchableUrl(result.url);
        tracker.recordFetchAttempt();
        const article = await this.fetchAndExtract(result.url, result.title);
        if (!article) {
          return;
        }
        articles.push({
          title: article.title,
          url: result.url,
          content: article.content,
          fetchedAt: article.fetchedAt,
          contentHash: article.contentHash,
          extractor: "mozilla-readability",
          searchRank: searchResults.indexOf(result) + 1,
          snippet: result.snippet,
          cacheHit: article.cacheHit,
        });
      } catch (error) {
        console.error(`Source fetch failed for ${result.url}:`, error);
        tracker.addDiagnostic({
          stage: "fetch",
          code: error instanceof ObservationError ? error.code : "FETCH_FAILED",
          message: "source fetch failed",
          sourceUrl: result.url,
          retryable: error instanceof ObservationError && error.code === "TIMEOUT",
        });
      }
    });

    if (articles.length === 0) {
      throw new ObservationError("EXTRACTION_FAILED");
    }

    const summarized = this.deps.summarizer.summarizeTopic(
      topic,
      articles.map((article) => ({
        url: article.url,
        title: article.title,
        content: article.content,
      })),
      attemptedCount,
    );

    const observedAt = new Date();
    const structuredSources = articles.map((article, index) => ({
      id: `source-${index + 1}`,
      title: article.title,
      url: article.url,
      domain: new URL(article.url).hostname,
      sourceType: "unknown" as const,
      retrievedAt: article.fetchedAt.toISOString(),
      contentHash: article.contentHash,
      fetchStatus: "success" as const,
    }));
    const claims = articles.flatMap((article, index) =>
      extractClaims([{ id: `source-${index + 1}`, title: article.title, url: article.url, content: article.content }]),
    );
    const structuredEvidence = articles.flatMap((_, index) => {
      const sourceId = `source-${index + 1}`;
      const articleClaims = claims.filter((claim) => claim.id.startsWith(`claim-${sourceId}-`));
      return linkEvidence(
        articleClaims,
        articleClaims.map((claim) => ({
          sourceId,
          claimId: claim.id,
          relation: "supports" as const,
          evidenceText: claim.text,
          confidence: summarized.confidence,
        })),
        this.deps.config.maxEvidenceChars ?? 1000,
        new Set([sourceId]),
      );
    });
    const freshness = evaluateFreshness(structuredSources, request.freshness ?? {});
    const execution = tracker.complete(observedAt);
    const evidence = summarized.evidence.map((item) => ({
      ...item,
      sources: [item.source],
      confidence: summarized.confidence,
    }));
    const response: ObserveResponse = {
      topic,
      query: topic,
      summary: summarized.summary,
      confidence: summarized.confidence,
      cache_hit: articles.length > 0 && articles.every((article) => article.cacheHit ?? false),
      source_count: articles.length,
      sources: articles.map((article) => ({
        title: article.title,
        url: article.url,
        fetched_at: article.fetchedAt.toISOString(),
        content_hash: `sha256:${article.contentHash}`,
        extractor: article.extractor,
        search_rank: article.searchRank,
        snippet: article.snippet,
      })),
      evidence,
      observed_at: observedAt.toISOString(),
      schemaVersion: "1.1",
      claims,
      structuredSources,
      structuredEvidence,
      freshness,
      execution,
      context: request.context,
    };

    response.observationId = await this.deps.storage.saveObservation({
      topic,
      query: topic,
      summary: response.summary,
      confidence: response.confidence,
      cacheHit: response.cache_hit,
      sourceCount: response.source_count,
      evidence: response.evidence,
      observedAt,
      sources: articles,
      claims: response.claims,
      structuredEvidence: response.structuredEvidence,
      execution: response.execution,
      context: request.context,
    });

    return response;
  }

  async observeUrl(request: ObserveUrlRequest): Promise<ObserveUrlResponse> {
    const url = request.url.trim();
    assertFetchableUrl(url);

    const tracker = new ExecutionTracker();
    tracker.recordFetchAttempt();
    const article = await this.fetchAndExtract(url);

    if (!article) {
      throw new ObservationError("EXTRACTION_FAILED");
    }

    const summarized = this.deps.summarizer.summarizeUrl(url, {
      url,
      title: article.title,
      content: article.content,
    });
    const observedAt = new Date();
    const evidence = summarized.evidence.map((item) => ({
      ...item,
      sources: [item.source],
      confidence: summarized.confidence,
    }));
    const structuredSources = [
      {
        id: "source-1",
        title: article.title,
        url,
        domain: new URL(url).hostname,
        sourceType: "unknown" as const,
        retrievedAt: article.fetchedAt.toISOString(),
        contentHash: article.contentHash,
        fetchStatus: "success" as const,
      },
    ];
    const claims = extractClaims([
      { id: "source-1", title: article.title, url, content: article.content },
    ]);
    const structuredEvidence = linkEvidence(
      claims,
      claims.map((claim) => ({
        sourceId: "source-1",
        claimId: claim.id,
        relation: "supports" as const,
        evidenceText: claim.text,
        confidence: summarized.confidence,
      })),
      this.deps.config.maxEvidenceChars ?? 1000,
      new Set(["source-1"]),
    );

    return {
      title: article.title,
      summary: summarized.summary,
      content: article.content,
      evidence,
      observed_at: observedAt.toISOString(),
      cache_hit: article.cacheHit,
      source_count: 1,
      source: {
        title: article.title,
        url,
        fetched_at: article.fetchedAt.toISOString(),
        content_hash: `sha256:${article.contentHash}`,
        extractor: "mozilla-readability",
        snippet: article.content.slice(0, 240),
      },
      schemaVersion: "1.1",
      claims,
      structuredSources,
      structuredEvidence,
      freshness: evaluateFreshness(structuredSources, {}),
      execution: tracker.complete(observedAt),
    };
  }

  async recallObservation(topic: string): Promise<RecallObservationResponse> {
    const history = await this.deps.storage.recallObservations(topic);
    return { history };
  }

  async observeChanges(request: ObserveChangesRequest): Promise<ObservationChangesResult> {
    const baseline = request.baselineObservationId
      ? await this.deps.storage.getObservation?.(request.baselineObservationId)
      : request.baseline === "latest"
        ? await this.deps.storage.findLatestObservation?.(request.topic)
        : null;
    if (!baseline) throw new ObservationError("BASELINE_NOT_FOUND");
    const current = await this.observeTopic(request);
    if (!current.observationId) throw new ObservationError("STORE_FAILED");
    const comparison = compareClaims(
      baseline.claims ?? [],
      current.claims ?? [],
      current.execution?.status ?? "complete",
    );
    return {
      ...comparison,
      baselineObservationId: baseline.id,
      currentObservationId: current.observationId,
    };
  }

  async discover(request: DiscoverRequest): Promise<DiscoverResult> {
    if (!this.deps.searchProvider || request.seeds.length === 0) {
      throw new ObservationError("SEARCH_FAILED");
    }
    assertSafeObservationContext(request.context);
    const tracker = new ExecutionTracker();
    const results = [] as Array<{ seed: string; title: string; url: string; snippet?: string }>;
    for (const seed of request.seeds.slice(0, 20)) {
      const found = await this.deps.searchProvider.search(seed, Math.min(request.maxCandidates ?? 10, 20));
      tracker.recordSearch(trackerSearchCount(tracker) + found.length);
      results.push(...found.map((item) => ({ ...item, seed })));
    }
    const observedAt = new Date();
    return {
      candidates: discoverFromSearchResults(results, request.seen, Math.min(request.maxCandidates ?? 10, 100)),
      observedAt: observedAt.toISOString(),
      execution: tracker.complete(observedAt),
    };
  }

  async searchObservations(request: ObservationSearchRequest): Promise<ObservationSearchResult> {
    const limit = Math.min(request.limit ?? 20, this.deps.config.maxSearchLimit ?? 100);
    if (!this.deps.storage.searchObservations) return { items: [], nextCursor: undefined };
    return this.deps.storage.searchObservations({ ...request, limit });
  }

  async close(): Promise<void> {
    await this.deps.fetchProvider.close();
    await this.deps.storage.close();
  }

  private async fetchAndExtract(
    url: string,
    fallbackTitle?: string,
  ): Promise<FetchedArticle | null> {
    assertFetchableUrl(url);

    const cached = await this.deps.storage.getCachedPage(url, this.deps.config.cacheTtlDays);

    if (cached) {
      return {
        title: cached.title,
        content: cached.content,
        contentHash: cached.contentHash,
        fetchedAt: cached.fetchedAt,
        cacheHit: true,
      };
    }

    const fetched = await this.deps.fetchProvider.fetch(url);
    const extracted = this.deps.extractor.extract(fetched.html, fetched.url);

    if (!extracted?.content) {
      return null;
    }

    const title = extracted.title || fallbackTitle || fetched.title;
    const contentHash = hashContent(extracted.content);
    const fetchedAt = new Date();

    await this.deps.storage.upsertFetchedPage({
      url: fetched.url,
      title,
      content: extracted.content,
      contentHash,
      fetchedAt,
    });

    return {
      title,
      content: extracted.content,
      contentHash,
      fetchedAt,
      cacheHit: false,
    };
  }
}

function trackerSearchCount(tracker: ExecutionTracker): number {
  return tracker.complete(new Date()).searchResultCount;
}
