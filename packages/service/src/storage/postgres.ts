import { randomUUID } from "node:crypto";
import pg from "pg";
import type { ObservationHistoryEntry } from "@observatory/types";
import type { CachedPageRecord, SaveObservationInput, Storage, StoredObservation } from "./types.js";
import { runMigrations, serializeJsonb } from "./migrations.js";

export class PostgresStorage implements Storage {
  private readonly pool: pg.Pool;

  constructor(databaseUrl: string) {
    this.pool = new pg.Pool({ connectionString: databaseUrl });
  }

  async init(): Promise<void> {
    await runMigrations(this.pool);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async getCachedPage(url: string, ttlDays: number): Promise<CachedPageRecord | null> {
    const result = await this.pool.query<{
      url: string;
      title: string | null;
      content: string | null;
      content_hash: string | null;
      fetched_at: Date;
      last_verified_at: Date;
    }>(
      `SELECT url, title, content, content_hash, fetched_at, last_verified_at
       FROM fetched_pages
       WHERE url = $1
         AND last_verified_at >= NOW() - ($2::int * INTERVAL '1 day')`,
      [url, ttlDays],
    );

    const row = result.rows[0];
    if (!row?.content) {
      return null;
    }

    return {
      url: row.url,
      title: row.title ?? row.url,
      content: row.content,
      contentHash: row.content_hash ?? "",
      fetchedAt: row.fetched_at,
      lastVerifiedAt: row.last_verified_at,
    };
  }

  async upsertFetchedPage(input: {
    url: string;
    title: string;
    content: string;
    contentHash: string;
    fetchedAt: Date;
  }): Promise<void> {
    await this.pool.query(
      `INSERT INTO fetched_pages (id, url, title, content, content_hash, fetched_at, last_verified_at)
       VALUES ($1, $2, $3, $4, $5, $6, $6)
       ON CONFLICT (url) DO UPDATE SET
         title = EXCLUDED.title,
         content = EXCLUDED.content,
         content_hash = EXCLUDED.content_hash,
         fetched_at = EXCLUDED.fetched_at,
         last_verified_at = EXCLUDED.last_verified_at`,
      [randomUUID(), input.url, input.title, input.content, input.contentHash, input.fetchedAt],
    );
  }

  async saveObservation(input: SaveObservationInput): Promise<string> {
    const observationId = randomUUID();
    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO observations (id, topic, query, summary, confidence, cache_hit, source_count, evidence, claims, structured_evidence, execution, context, observed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [
          observationId,
          input.topic,
          input.query,
          input.summary,
          input.confidence,
          input.cacheHit,
          input.sourceCount,
          serializeJsonb(input.evidence),
          serializeJsonb(input.claims ?? []),
          serializeJsonb(input.structuredEvidence ?? []),
          serializeJsonb(input.execution ?? null),
          serializeJsonb(input.context ?? null),
          input.observedAt,
        ],
      );

      for (const source of input.sources) {
        await client.query(
          `INSERT INTO observation_sources (id, observation_id, title, url, content, fetched_at, content_hash, extractor, search_rank, snippet)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            randomUUID(),
            observationId,
            source.title,
            source.url,
            source.content,
            source.fetchedAt,
            source.contentHash,
            source.extractor,
            source.searchRank ?? null,
            source.snippet ?? null,
          ],
        );
      }

      await client.query("COMMIT");
      return observationId;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async findLatestObservation(topic: string): Promise<StoredObservation | null> {
    const result = await this.pool.query<{
      id: string;
      topic: string;
      query: string;
      summary: string | null;
      confidence: number | null;
      cache_hit: boolean;
      source_count: number;
      evidence: unknown;
      claims: unknown;
      structured_evidence: unknown;
      execution: unknown;
      context: unknown;
      observed_at: Date;
    }>(
      `SELECT id, topic, query, summary, confidence, cache_hit, source_count, evidence, claims, structured_evidence, execution, context, observed_at
       FROM observations WHERE lower(topic) = lower($1)
       ORDER BY observed_at DESC, id DESC LIMIT 1`,
      [topic.trim()],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      topic: row.topic,
      query: row.query,
      summary: row.summary ?? "",
      confidence: row.confidence ?? 0,
      cacheHit: row.cache_hit,
      sourceCount: row.source_count,
      evidence: (row.evidence as StoredObservation["evidence"]) ?? [],
      claims: (row.claims as StoredObservation["claims"]) ?? [],
      structuredEvidence: (row.structured_evidence as StoredObservation["structuredEvidence"]) ?? [],
      execution: (row.execution as StoredObservation["execution"]) ?? undefined,
      context: (row.context as StoredObservation["context"]) ?? undefined,
      observedAt: row.observed_at,
      sources: [],
    };
  }

  async getObservation(id: string): Promise<StoredObservation | null> {
    const result = await this.pool.query<{
      id: string;
      topic: string;
      query: string;
      summary: string | null;
      confidence: number | null;
      cache_hit: boolean;
      source_count: number;
      evidence: unknown;
      claims: unknown;
      structured_evidence: unknown;
      execution: unknown;
      context: unknown;
      observed_at: Date;
    }>(
      `SELECT id, topic, query, summary, confidence, cache_hit, source_count, evidence, claims, structured_evidence, execution, context, observed_at
       FROM observations WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      topic: row.topic,
      query: row.query,
      summary: row.summary ?? "",
      confidence: row.confidence ?? 0,
      cacheHit: row.cache_hit,
      sourceCount: row.source_count,
      evidence: (row.evidence as StoredObservation["evidence"]) ?? [],
      claims: (row.claims as StoredObservation["claims"]) ?? [],
      structuredEvidence: (row.structured_evidence as StoredObservation["structuredEvidence"]) ?? [],
      execution: (row.execution as StoredObservation["execution"]) ?? undefined,
      context: (row.context as StoredObservation["context"]) ?? undefined,
      observedAt: row.observed_at,
      sources: [],
    };
  }

  async recallObservations(topic: string): Promise<ObservationHistoryEntry[]> {
    const result = await this.pool.query<{
      summary: string | null;
      confidence: number | null;
      observed_at: Date;
    }>(
      `SELECT summary, confidence, observed_at
       FROM observations
       WHERE lower(topic) = lower($1)
       ORDER BY observed_at DESC
       LIMIT 20`,
      [topic.trim()],
    );

    return result.rows.map((row) => ({
      summary: row.summary ?? "",
      confidence: row.confidence ?? 0,
      observed_at: row.observed_at.toISOString(),
    }));
  }
}

export { serializeJsonb } from "./migrations.js";
