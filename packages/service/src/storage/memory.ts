import { createHash, randomUUID } from "node:crypto";
import type { ObservationHistoryEntry } from "@observatory/types";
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
