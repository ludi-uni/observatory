import { Hono } from "hono";
import { bearerAuth } from "hono/bearer-auth";
import type {
  ErrorResponse,
  HealthResponse,
  ObserveRequest,
  ObserveUrlRequest,
  DiscoverRequest,
  ObservationSearchRequest,
  ObserveChangesRequest,
} from "@observatory/types";
import type { ServiceConfig } from "./config.js";
import type { ObservationEngine } from "./engine.js";
import { ObservationError } from "./errors.js";
import { assertFetchableUrl } from "./security/url-policy.js";
import { FixedWindowRateLimiter, ObservationConcurrencyLimiter } from "./security/rate-limit.js";
import type { ObservationJobService, JobRequestType } from "./jobs/store.js";

export function createApp(
  config: ServiceConfig,
  engine: ObservationEngine,
  jobService?: ObservationJobService,
): Hono {
  const app = new Hono();

  if (config.apiKey) {
    app.use("/v1/*", bearerAuth({ token: config.apiKey }));
  }

  const rateLimiter = new FixedWindowRateLimiter(
    config.rateLimitWindowSec * 1000,
    config.rateLimitMax,
  );
  const concurrencyLimiter = new ObservationConcurrencyLimiter(config.maxConcurrentObservations);
  app.use("/v1/*", async (c, next) => {
    const authorization = c.req.header("Authorization") ?? "";
    const apiKey = authorization.startsWith("Bearer ")
      ? authorization.slice("Bearer ".length)
      : undefined;
    const forwarded = c.req.header("X-Forwarded-For")?.split(",")[0]?.trim();
    const clientKey = apiKey
      ? `api:${apiKey}`
      : `ip:${forwarded || c.req.header("X-Real-IP") || "unknown"}`;
    if (!rateLimiter.allow(clientKey)) {
      return c.json({ success: false, error: "RATE_LIMITED" }, 429, {
        "Retry-After": String(Math.max(1, config.rateLimitWindowSec)),
      });
    }
    const observationPath =
      c.req.path.endsWith("/observe") ||
      c.req.path.endsWith("/observe-url") ||
      c.req.path.endsWith("/observe-changes") ||
      c.req.path.endsWith("/discover") ||
      c.req.path.endsWith("/observations/search") ||
      c.req.path.endsWith("/observation-jobs");
    if (c.req.method !== "POST" || !observationPath) {
      return next();
    }
    return concurrencyLimiter.run(next);
  });

  app.get("/health", (c) => {
    const body: HealthResponse = { status: "ok" };
    return c.json(body);
  });

  app.post("/v1/observe", async (c) => {
    const body = await c.req.json<ObserveRequest>();
    if (!body.topic?.trim()) {
      return serviceError(c, "SEARCH_FAILED", 400);
    }

    try {
      const result = await engine.observeTopic(body);
      return c.json(result);
    } catch (error) {
      return handleObservationError(c, error);
    }
  });

  app.post("/v1/observe-url", async (c) => {
    const body = await c.req.json<ObserveUrlRequest>();
    if (!body.url?.trim()) {
      return serviceError(c, "FETCH_FAILED", 400);
    }

    try {
      assertFetchableUrl(body.url.trim());
    } catch (error) {
      if (error instanceof ObservationError) {
        return serviceError(c, error.code, 400);
      }
      return serviceError(c, "FETCH_FAILED", 400);
    }

    try {
      const result = await engine.observeUrl(body);
      return c.json(result);
    } catch (error) {
      return handleObservationError(c, error);
    }
  });

  app.get("/v1/observation", async (c) => {
    const topic = c.req.query("topic");
    if (!topic?.trim()) {
      return serviceError(c, "SEARCH_FAILED", 400);
    }

    try {
      const result = await engine.recallObservation(topic);
      return c.json(result);
    } catch (error) {
      return handleObservationError(c, error);
    }
  });

  app.post("/v1/discover", async (c) => {
    const body = await c.req.json<DiscoverRequest>();
    if (!Array.isArray(body.seeds) || body.seeds.length === 0 || body.seeds.some((seed) => !seed?.trim())) {
      return serviceError(c, "SEARCH_FAILED", 400);
    }
    try {
      return c.json(await engine.discover(body));
    } catch (error) {
      return handleObservationError(c, error);
    }
  });

  app.post("/v1/observe-changes", async (c) => {
    const body = await c.req.json<ObserveChangesRequest>();
    if (!body.topic?.trim() || (!body.baselineObservationId && body.baseline !== "latest")) {
      return serviceError(c, "BASELINE_NOT_FOUND", 400);
    }
    try {
      return c.json(await engine.observeChanges(body));
    } catch (error) {
      return handleObservationError(c, error);
    }
  });

  app.post("/v1/observations/search", async (c) => {
    const body = await c.req.json<ObservationSearchRequest>();
    try {
      return c.json(await engine.searchObservations(body));
    } catch (error) {
      return handleObservationError(c, error);
    }
  });

  app.post("/v1/observation-jobs", async (c) => {
    if (!jobService) return serviceError(c, "JOB_NOT_FOUND", 503);
    const body = await c.req.json<{ requestType?: JobRequestType; request?: unknown }>();
    if (!body.requestType || !body.request || !["observe", "observe_changes", "discover"].includes(body.requestType)) {
      return serviceError(c, "SEARCH_FAILED", 400);
    }
    try {
      const job = await jobService.start(body.requestType, body.request as never);
      return c.json(publicJob(job), 202);
    } catch (error) {
      return handleObservationError(c, error);
    }
  });

  app.get("/v1/observation-jobs/:id", async (c) => {
    if (!jobService) return serviceError(c, "JOB_NOT_FOUND", 503);
    const job = await jobService.get(c.req.param("id"));
    if (!job) return serviceError(c, "JOB_NOT_FOUND", 404);
    return c.json(publicJob(job));
  });

  app.get("/v1/observation-jobs/:id/result", async (c) => {
    if (!jobService) return serviceError(c, "JOB_NOT_FOUND", 503);
    const job = await jobService.get(c.req.param("id"));
    if (!job) return serviceError(c, "JOB_NOT_FOUND", 404);
    if (job.status !== "completed") return c.json(publicJob(job), 409);
    return c.json({ job: publicJob(job), result: job.result });
  });

  app.delete("/v1/observation-jobs/:id", async (c) => {
    if (!jobService) return serviceError(c, "JOB_NOT_FOUND", 503);
    const cancelled = await jobService.cancel(c.req.param("id"));
    if (!cancelled) return serviceError(c, "JOB_NOT_FOUND", 404);
    return c.json({ status: "cancelled", id: c.req.param("id") });
  });

  return app;
}

function serviceError(
  c: { json: (data: ErrorResponse, status?: number) => Response },
  error: ErrorResponse["error"],
  status = 500,
) {
  return c.json({ success: false, error }, status);
}

function handleObservationError(
  c: { json: (data: ErrorResponse, status?: number) => Response },
  error: unknown,
) {
  if (error instanceof ObservationError) {
    const status = error.code === "TIMEOUT" ? 504 : error.code === "BASELINE_NOT_FOUND" || error.code === "JOB_NOT_FOUND" ? 404 : error.code.includes("PROFILE") || error.code === "INVALID_CONTEXT" ? 400 : 502;
    return serviceError(c, error.code, status);
  }

  console.error("Unhandled observation error:", error);
  return serviceError(c, "EXTRACTION_FAILED", 500);
}

function publicJob(job: { id: string; status: string; requestType: string; createdAt: string; startedAt?: string; completedAt?: string; progress?: unknown; error?: unknown; result?: unknown }) {
  return {
    id: job.id,
    status: job.status,
    requestType: job.requestType,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    progress: job.progress,
    error: job.error,
    ...(job.status === "completed" ? { result: job.result } : {}),
  };
}
