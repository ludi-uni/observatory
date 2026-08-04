export interface ServiceConfig {
  port: number;
  apiKey?: string;
  fetchTimeoutMs: number;
  searxngUrl?: string;
  databaseUrl?: string;
  cacheTtlDays: number;
  searchResultLimit: number;
  fetchConcurrency: number;
  usePlaywright: boolean;
  userAgent: string;
  rateLimitWindowSec: number;
  rateLimitMax: number;
  maxConcurrentObservations: number;
  defaultProfile: string;
  profilesPath: string;
  shallowPlaywrightFallback?: boolean;
  jobWorkerEnabled?: boolean;
  jobPollIntervalMs?: number;
  jobRetentionHours?: number;
  staleJobTimeoutSec?: number;
  maxEvidenceChars?: number;
  maxSearchLimit?: number;
  httpFetchEnabled?: boolean;
}

export function loadConfig(): ServiceConfig {
  const port = Number(process.env.PORT ?? "52033");
  const apiKey = process.env.API_KEY || undefined;
  const fetchTimeoutMs = Number(process.env.FETCH_TIMEOUT ?? "30") * 1000;
  const searxngUrl = process.env.SEARXNG_URL?.replace(/\/$/, "") || undefined;
  const databaseUrl = process.env.DATABASE_URL || undefined;
  const cacheTtlDays = Number(process.env.CACHE_TTL_DAYS ?? "7");
  const searchResultLimit = Number(process.env.SEARCH_RESULT_LIMIT ?? "5");
  const fetchConcurrency = Number(process.env.FETCH_CONCURRENCY ?? "3");
  const usePlaywright = process.env.USE_PLAYWRIGHT !== "false";
  const userAgent =
    process.env.OBSERVATORY_USER_AGENT ??
    "ObservatoryBot/0.1 (+https://github.com/ludi-uni/observatory)";
  const rateLimitWindowSec = Number(process.env.OBSERVATORY_RATE_LIMIT_WINDOW_SEC ?? "60");
  const rateLimitMax = Number(process.env.OBSERVATORY_RATE_LIMIT_MAX ?? "30");
  const maxConcurrentObservations = Number(
    process.env.OBSERVATORY_MAX_CONCURRENT_OBSERVATIONS ?? "3",
  );
  const defaultProfile = process.env.OBSERVATORY_DEFAULT_PROFILE ?? "default";
  const profilesPath =
    process.env.OBSERVATORY_PROFILES_PATH ?? "config/observation-profiles.json";
  const shallowPlaywrightFallback = process.env.OBSERVATORY_PLAYWRIGHT_FALLBACK === "true";
  const jobWorkerEnabled = process.env.OBSERVATORY_JOB_WORKER_ENABLED !== "false";
  const jobPollIntervalMs = Number(process.env.OBSERVATORY_JOB_POLL_INTERVAL_MS ?? "1000");
  const jobRetentionHours = Number(process.env.OBSERVATORY_JOB_RETENTION_HOURS ?? "168");
  const staleJobTimeoutSec = Number(process.env.OBSERVATORY_STALE_JOB_TIMEOUT_SEC ?? "300");
  const maxEvidenceChars = Number(process.env.OBSERVATORY_MAX_EVIDENCE_CHARS ?? "1000");
  const maxSearchLimit = Number(process.env.OBSERVATORY_MAX_SEARCH_LIMIT ?? "100");
  const httpFetchEnabled = process.env.OBSERVATORY_HTTP_FETCH_ENABLED !== "false";

  return {
    port,
    apiKey,
    fetchTimeoutMs,
    searxngUrl,
    databaseUrl,
    cacheTtlDays,
    searchResultLimit,
    fetchConcurrency,
    usePlaywright,
    userAgent,
    rateLimitWindowSec,
    rateLimitMax,
    maxConcurrentObservations,
    defaultProfile,
    profilesPath,
    shallowPlaywrightFallback,
    jobWorkerEnabled,
    jobPollIntervalMs,
    jobRetentionHours,
    staleJobTimeoutSec,
    maxEvidenceChars,
    maxSearchLimit,
    httpFetchEnabled,
  };
}
