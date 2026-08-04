import type pg from "pg";

export const CONTINUOUS_OBSERVATION_MIGRATION = `
CREATE TABLE IF NOT EXISTS observations (
  id UUID PRIMARY KEY,
  topic TEXT NOT NULL,
  summary TEXT,
  confidence REAL,
  evidence JSONB,
  query TEXT NOT NULL DEFAULT '',
  cache_hit BOOLEAN NOT NULL DEFAULT FALSE,
  source_count INTEGER NOT NULL DEFAULT 0,
  observed_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS observation_sources (
  id UUID PRIMARY KEY,
  observation_id UUID NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
  title TEXT,
  url TEXT NOT NULL,
  content TEXT,
  fetched_at TIMESTAMPTZ NOT NULL,
  content_hash TEXT,
  extractor TEXT,
  search_rank INTEGER,
  snippet TEXT,
  canonical_url TEXT,
  published_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  source_type TEXT NOT NULL DEFAULT 'unknown',
  fetch_status TEXT NOT NULL DEFAULT 'success'
);
CREATE TABLE IF NOT EXISTS fetched_pages (
  id UUID PRIMARY KEY,
  url TEXT UNIQUE NOT NULL,
  title TEXT,
  content TEXT,
  content_hash TEXT,
  fetched_at TIMESTAMPTZ NOT NULL,
  last_verified_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS search_queries (
  id UUID PRIMARY KEY,
  query TEXT NOT NULL,
  query_hash TEXT NOT NULL,
  searched_at TIMESTAMPTZ NOT NULL
);
ALTER TABLE observations ADD COLUMN IF NOT EXISTS query TEXT NOT NULL DEFAULT '';
ALTER TABLE observations ADD COLUMN IF NOT EXISTS cache_hit BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE observations ADD COLUMN IF NOT EXISTS source_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE observations ADD COLUMN IF NOT EXISTS evidence JSONB;
ALTER TABLE observations ADD COLUMN IF NOT EXISTS claims JSONB;
ALTER TABLE observations ADD COLUMN IF NOT EXISTS structured_evidence JSONB;
ALTER TABLE observations ADD COLUMN IF NOT EXISTS execution JSONB;
ALTER TABLE observations ADD COLUMN IF NOT EXISTS context JSONB;
ALTER TABLE observation_sources ADD COLUMN IF NOT EXISTS content_hash TEXT;
ALTER TABLE observation_sources ADD COLUMN IF NOT EXISTS extractor TEXT;
ALTER TABLE observation_sources ADD COLUMN IF NOT EXISTS search_rank INTEGER;
ALTER TABLE observation_sources ADD COLUMN IF NOT EXISTS snippet TEXT;
ALTER TABLE observation_sources ADD COLUMN IF NOT EXISTS canonical_url TEXT;
ALTER TABLE observation_sources ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
ALTER TABLE observation_sources ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;
ALTER TABLE observation_sources ADD COLUMN IF NOT EXISTS source_type TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE observation_sources ADD COLUMN IF NOT EXISTS fetch_status TEXT NOT NULL DEFAULT 'success';
CREATE TABLE IF NOT EXISTS observation_claims (
  id TEXT NOT NULL,
  observation_id UUID NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  normalized_text TEXT,
  fingerprint TEXT,
  confidence REAL NOT NULL DEFAULT 0,
  support_count INTEGER NOT NULL DEFAULT 0,
  contradiction_count INTEGER NOT NULL DEFAULT 0,
  evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  PRIMARY KEY (observation_id, id)
);
CREATE TABLE IF NOT EXISTS observation_evidence (
  id TEXT NOT NULL,
  observation_id UUID NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
  claim_id TEXT NOT NULL,
  source_id UUID NOT NULL REFERENCES observation_sources(id) ON DELETE CASCADE,
  relation TEXT NOT NULL,
  evidence_text TEXT,
  heading TEXT,
  paragraph_index INTEGER,
  selector TEXT,
  confidence REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (observation_id, id)
);
CREATE TABLE IF NOT EXISTS observation_contexts (
  observation_id UUID PRIMARY KEY REFERENCES observations(id) ON DELETE CASCADE,
  consumer TEXT,
  agent TEXT,
  purpose TEXT,
  session_id TEXT,
  correlation_id TEXT,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  external_ids JSONB NOT NULL DEFAULT '[]'::jsonb
);
CREATE TABLE IF NOT EXISTS event_clusters (
  id UUID PRIMARY KEY,
  title TEXT NOT NULL,
  normalized_topic TEXT NOT NULL,
  first_seen_at TIMESTAMPTZ NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL,
  centroid_fingerprint TEXT
);
CREATE TABLE IF NOT EXISTS event_cluster_members (
  event_cluster_id UUID NOT NULL REFERENCES event_clusters(id) ON DELETE CASCADE,
  observation_id UUID NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
  PRIMARY KEY (event_cluster_id, observation_id)
);
CREATE TABLE IF NOT EXISTS observation_diffs (
  id UUID PRIMARY KEY,
  baseline_observation_id UUID REFERENCES observations(id),
  current_observation_id UUID NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
  changed BOOLEAN NOT NULL,
  result JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS observation_jobs (
  id UUID PRIMARY KEY,
  status TEXT NOT NULL,
  request_type TEXT NOT NULL,
  request JSONB NOT NULL,
  result JSONB,
  error JSONB,
  progress JSONB,
  created_at TIMESTAMPTZ NOT NULL,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  lease_until TIMESTAMPTZ,
  retention_until TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS observations_topic_observed_idx ON observations (lower(topic), observed_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS observations_observed_idx ON observations (observed_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS observations_evidence_fts_idx ON observations USING gin (to_tsvector('simple', coalesce(topic, '') || ' ' || coalesce(summary, '')));
CREATE INDEX IF NOT EXISTS observation_sources_url_idx ON observation_sources (url);
CREATE INDEX IF NOT EXISTS observation_sources_hash_idx ON observation_sources (content_hash);
CREATE INDEX IF NOT EXISTS observation_claims_fingerprint_idx ON observation_claims (fingerprint);
CREATE INDEX IF NOT EXISTS observation_jobs_status_idx ON observation_jobs (status, created_at);
CREATE INDEX IF NOT EXISTS observation_contexts_consumer_idx ON observation_contexts (consumer, purpose);
CREATE INDEX IF NOT EXISTS event_cluster_members_observation_idx ON event_cluster_members (observation_id);
`;

export async function runMigrations(pool: Pick<pg.Pool, "query">): Promise<void> {
  await pool.query(CONTINUOUS_OBSERVATION_MIGRATION);
}

export function serializeJsonb(value: unknown): string {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) throw new TypeError("JSONB value must be JSON-serializable");
  return serialized;
}
