import { createHash, randomUUID } from "node:crypto";
import type { ObservationHistoryEntry, ObservationSearchRequest, ObservationSearchResult } from "@observatory/types";
import type { CachedPageRecord, SaveObservationInput, Storage, StoredObservation } from "./types.js";

interface MemoryObservation extends ObservationHistoryEntry, StoredObservation {
  topicKey: string;
  evidence: SaveObservationInput["evidence"];
  sources: SaveObservationInput["sources"];
}

export class MemoryStorage implements Storage {
  private readonly pages = new Map<string, CachedPageRecord>();
  private readonly observations: MemoryObservation[] = [];

  async init(): Promise<void> {
    // no-op
  }

  async close(): Promise<void> {
    // no-op
  }

  async getCachedPage(url: string, ttlDays: number): Promise<CachedPageRecord | null> {
    const record = this.pages.get(url);
    if (!record) {
      return null;
    }

    const ttlMs = ttlDays * 24 * 60 * 60 * 1000;
    if (Date.now() - record.lastVerifiedAt.getTime() > ttlMs) {
      return null;
    }

    return record;
  }

  async upsertFetchedPage(input: {
    url: string;
    title: string;
    content: string;
    contentHash: string;
    fetchedAt: Date;
  }): Promise<void> {
    this.pages.set(input.url, {
      url: input.url,
      title: input.title,
      content: input.content,
      contentHash: input.contentHash,
      fetchedAt: input.fetchedAt,
      lastVerifiedAt: input.fetchedAt,
    });
  }

  async saveObservation(input: SaveObservationInput): Promise<string> {
    const id = randomUUID();
    this.observations.unshift({
      id,
      topicKey: input.topic.trim().toLowerCase(),
      topic: input.topic,
      query: input.query,
      summary: input.summary,
      confidence: input.confidence,
      cacheHit: input.cacheHit,
      sourceCount: input.sourceCount,
      evidence: input.evidence,
      observedAt: input.observedAt,
      sources: input.sources,
      claims: input.claims,
      structuredEvidence: input.structuredEvidence,
      execution: input.execution,
      context: input.context,
      observed_at: input.observedAt.toISOString(),
    });
    return id;
  }

  async findLatestObservation(topic: string): Promise<StoredObservation | null> {
    return this.observations.find((entry) => entry.topicKey === topic.trim().toLowerCase()) ?? null;
  }

  async getObservation(id: string): Promise<StoredObservation | null> {
    return this.observations.find((entry) => entry.id === id) ?? null;
  }

  async searchObservations(request: ObservationSearchRequest): Promise<ObservationSearchResult> {
    const limit = Math.min(Math.max(request.limit ?? 20, 1), 100);
    const offset = request.cursor ? Number.parseInt(request.cursor, 10) || 0 : 0;
    const from = request.from ? new Date(request.from).getTime() : undefined;
    const to = request.to ? new Date(request.to).getTime() : undefined;
    const filtered = this.observations.filter((entry) => {
      const haystack = `${entry.topic} ${entry.summary}`.toLowerCase();
      if (request.query && !haystack.includes(request.query.toLowerCase())) return false;
      if (request.topic && entry.topic.toLowerCase() !== request.topic.toLowerCase()) return false;
      if (request.consumer && entry.context?.consumer !== request.consumer) return false;
      if (request.agent && entry.context?.agent !== request.agent) return false;
      if (request.purpose && entry.context?.purpose !== request.purpose) return false;
      if (request.tags && !request.tags.every((tag) => entry.context?.tags?.includes(tag))) return false;
      if (request.minConfidence !== undefined && entry.confidence < request.minConfidence) return false;
      if (request.status && entry.execution?.status !== request.status) return false;
      if (from !== undefined && entry.observedAt.getTime() < from) return false;
      if (to !== undefined && entry.observedAt.getTime() > to) return false;
      return true;
    });
    const items = filtered.slice(offset, offset + limit).map((entry) => ({
      observationId: entry.id,
      topic: entry.topic,
      summary: entry.summary,
      confidence: entry.confidence,
      observedAt: entry.observedAt.toISOString(),
      sourceCount: entry.sourceCount,
      status: entry.execution?.status,
      context: entry.context,
    }));
    return { items, nextCursor: offset + limit < filtered.length ? String(offset + limit) : undefined };
  }

  async recallObservations(topic: string): Promise<ObservationHistoryEntry[]> {
    const key = topic.trim().toLowerCase();
    return this.observations
      .filter((entry) => entry.topicKey === key)
      .map((entry) => ({
        summary: entry.summary,
        confidence: entry.confidence,
        observed_at: entry.observed_at,
      }));
  }
}

export function hashContent(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}
