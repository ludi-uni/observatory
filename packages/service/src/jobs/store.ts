import { randomUUID } from "node:crypto";
import pg from "pg";
import type {
  DiscoverRequest,
  DiscoverResult,
  ObservationChangesResult,
  ObservationJob,
  ObserveChangesRequest,
  ObserveRequest,
} from "@observatory/types";
import { runMigrations } from "../storage/migrations.js";

export type JobRequestType = "observe" | "observe_changes" | "discover";
export type JobRequest = ObserveRequest | ObserveChangesRequest | DiscoverRequest;

export interface JobRecord extends ObservationJob {
  request: JobRequest;
  result?: unknown;
  leaseUntil?: string;
}

export interface JobStore {
  enqueue(type: JobRequestType, request: JobRequest): Promise<JobRecord>;
  get(id: string): Promise<JobRecord | null>;
  claimNext(): Promise<JobRecord | null>;
  updateProgress(id: string, progress: NonNullable<ObservationJob["progress"]>): Promise<void>;
  complete(id: string, result: unknown): Promise<void>;
  fail(id: string, error: { code: string; message: string; retryable: boolean }): Promise<void>;
  cancel(id: string): Promise<boolean>;
  recoverStale(now?: Date): Promise<number>;
}

export class MemoryJobStore implements JobStore {
  private readonly jobs = new Map<string, JobRecord>();

  async enqueue(requestType: JobRequestType, request: JobRequest): Promise<JobRecord> {
    const job: JobRecord = {
      id: randomUUID(),
      status: "queued",
      requestType,
      request,
      createdAt: new Date().toISOString(),
    };
    this.jobs.set(job.id, job);
    return clone(job);
  }

  async get(id: string): Promise<JobRecord | null> {
    const job = this.jobs.get(id);
    return job ? clone(job) : null;
  }

  async claimNext(): Promise<JobRecord | null> {
    const job = [...this.jobs.values()].find((candidate) => candidate.status === "queued");
    if (!job) return null;
    job.status = "running";
    job.startedAt = new Date().toISOString();
    job.leaseUntil = new Date(Date.now() + 300_000).toISOString();
    return clone(job);
  }

  async updateProgress(id: string, progress: NonNullable<ObservationJob["progress"]>): Promise<void> {
    const job = this.jobs.get(id);
    if (job) job.progress = progress;
  }

  async complete(id: string, result: unknown): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) return;
    job.status = "completed";
    job.result = result;
    job.completedAt = new Date().toISOString();
    job.leaseUntil = undefined;
  }

  async fail(id: string, error: { code: string; message: string; retryable: boolean }): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) return;
    job.status = "failed";
    job.error = error;
    job.completedAt = new Date().toISOString();
    job.leaseUntil = undefined;
  }

  async cancel(id: string): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job || (job.status !== "queued" && job.status !== "running")) return false;
    job.status = "cancelled";
    job.completedAt = new Date().toISOString();
    return true;
  }

  async recoverStale(now = new Date()): Promise<number> {
    let count = 0;
    for (const job of this.jobs.values()) {
      if (job.status === "running" && job.leaseUntil && new Date(job.leaseUntil) <= now) {
        await this.fail(job.id, { code: "STALE_JOB", message: "job lease expired", retryable: true });
        count += 1;
      }
    }
    return count;
  }
}

export class PostgresJobStore implements JobStore {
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

  async enqueue(requestType: JobRequestType, request: JobRequest): Promise<JobRecord> {
    const id = randomUUID();
    const createdAt = new Date();
    await this.pool.query(
      `INSERT INTO observation_jobs (id, status, request_type, request, created_at)
       VALUES ($1, 'queued', $2, $3, $4)`,
      [id, requestType, request, createdAt],
    );
    return {
      id,
      status: "queued",
      requestType,
      request,
      createdAt: createdAt.toISOString(),
    };
  }

  async get(id: string): Promise<JobRecord | null> {
    const result = await this.pool.query<JobRow>(
      `SELECT id, status, request_type, request, result, error, progress, created_at, started_at, completed_at, lease_until
       FROM observation_jobs WHERE id = $1`,
      [id],
    );
    return result.rows[0] ? toJobRecord(result.rows[0]) : null;
  }

  async claimNext(): Promise<JobRecord | null> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query<JobRow>(
        `SELECT id, status, request_type, request, result, error, progress, created_at, started_at, completed_at, lease_until
         FROM observation_jobs WHERE status = 'queued'
         ORDER BY created_at ASC, id ASC LIMIT 1 FOR UPDATE SKIP LOCKED`,
      );
      const row = result.rows[0];
      if (!row) {
        await client.query("COMMIT");
        return null;
      }
      const startedAt = new Date();
      const leaseUntil = new Date(startedAt.getTime() + 300_000);
      await client.query(
        `UPDATE observation_jobs SET status = 'running', started_at = $2, lease_until = $3 WHERE id = $1`,
        [row.id, startedAt, leaseUntil],
      );
      await client.query("COMMIT");
      row.status = "running";
      row.started_at = startedAt;
      row.lease_until = leaseUntil;
      return toJobRecord(row);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async updateProgress(id: string, progress: NonNullable<ObservationJob["progress"]>): Promise<void> {
    await this.pool.query(`UPDATE observation_jobs SET progress = $2 WHERE id = $1`, [id, progress]);
  }

  async complete(id: string, result: unknown): Promise<void> {
    await this.pool.query(
      `UPDATE observation_jobs SET status = 'completed', result = $2, completed_at = NOW(), lease_until = NULL WHERE id = $1`,
      [id, result],
    );
  }

  async fail(id: string, error: { code: string; message: string; retryable: boolean }): Promise<void> {
    await this.pool.query(
      `UPDATE observation_jobs SET status = 'failed', error = $2, completed_at = NOW(), lease_until = NULL WHERE id = $1`,
      [id, error],
    );
  }

  async cancel(id: string): Promise<boolean> {
    const result = await this.pool.query(
      `UPDATE observation_jobs SET status = 'cancelled', completed_at = NOW() WHERE id = $1 AND status IN ('queued', 'running')`,
      [id],
    );
    return result.rowCount === 1;
  }

  async recoverStale(now = new Date()): Promise<number> {
    const result = await this.pool.query(
      `UPDATE observation_jobs SET status = 'failed', error = $2, completed_at = $1, lease_until = NULL
       WHERE status = 'running' AND lease_until IS NOT NULL AND lease_until <= $1`,
      [now, { code: "STALE_JOB", message: "job lease expired", retryable: true }],
    );
    return result.rowCount ?? 0;
  }
}

interface JobRow {
  id: string;
  status: ObservationJob["status"];
  request_type: JobRequestType;
  request: JobRequest;
  result: unknown;
  error: ObservationJob["error"];
  progress: ObservationJob["progress"];
  created_at: Date;
  started_at: Date | null;
  completed_at: Date | null;
  lease_until: Date | null;
}

function toJobRecord(row: JobRow): JobRecord {
  return {
    id: row.id,
    status: row.status,
    requestType: row.request_type,
    request: row.request,
    result: row.result ?? undefined,
    error: row.error ?? undefined,
    progress: row.progress ?? undefined,
    createdAt: row.created_at.toISOString(),
    startedAt: row.started_at?.toISOString(),
    completedAt: row.completed_at?.toISOString(),
    leaseUntil: row.lease_until?.toISOString(),
  };
}

export interface JobEngine {
  observeTopic(request: ObserveRequest): Promise<unknown>;
  observeChanges(request: ObserveChangesRequest): Promise<ObservationChangesResult>;
  discover(request: DiscoverRequest): Promise<DiscoverResult>;
}

export class ObservationJobService {
  constructor(
    private readonly engine: JobEngine,
    private readonly store: JobStore,
  ) {}

  start(type: JobRequestType, request: JobRequest): Promise<JobRecord> {
    return this.store.enqueue(type, request);
  }

  get(id: string): Promise<JobRecord | null> {
    return this.store.get(id);
  }

  cancel(id: string): Promise<boolean> {
    return this.store.cancel(id);
  }

  async runPending(): Promise<void> {
    const job = await this.store.claimNext();
    if (!job) return;
    try {
      await this.store.updateProgress(job.id, { stage: "running", completed: 0 });
      const result =
        job.requestType === "observe"
          ? await this.engine.observeTopic(job.request as ObserveRequest)
          : job.requestType === "observe_changes"
            ? await this.engine.observeChanges(job.request as ObserveChangesRequest)
            : await this.engine.discover(job.request as DiscoverRequest);
      await this.store.complete(job.id, result);
    } catch (error) {
      await this.store.fail(job.id, {
        code: error instanceof Error ? error.message : "JOB_FAILED",
        message: "observation job failed",
        retryable: false,
      });
    }
  }
}

function clone<T extends JobRecord>(job: T): T {
  return JSON.parse(JSON.stringify(job)) as T;
}
