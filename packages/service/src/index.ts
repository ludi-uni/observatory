#!/usr/bin/env node
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createObservationEngine } from "./bootstrap.js";
import { loadConfig } from "./config.js";
import { MemoryJobStore, ObservationJobService, PostgresJobStore } from "./jobs/store.js";

const config = loadConfig();
const engine = await createObservationEngine(config);
const jobStore = config.databaseUrl ? new PostgresJobStore(config.databaseUrl) : new MemoryJobStore();
if ("init" in jobStore && typeof jobStore.init === "function") await jobStore.init();
const jobService = new ObservationJobService(engine, jobStore);
const app = createApp(config, engine, jobService);
const workerTimer = config.jobWorkerEnabled
  ? setInterval(() => void jobService.runPending(), config.jobPollIntervalMs ?? 1000)
  : undefined;

const shutdown = async () => {
  await engine.close();
  if (workerTimer) clearInterval(workerTimer);
  if ("close" in jobStore && typeof jobStore.close === "function") await jobStore.close();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

serve(
  {
    fetch: app.fetch,
    port: config.port,
  },
  (info) => {
    console.error(`Observation Service listening on http://localhost:${info.port}`);
    console.error(
      `Mode: storage=${config.databaseUrl ? "postgres" : "memory"}, search=${config.searxngUrl ? "searxng" : "disabled"}, fetch=${config.usePlaywright ? "playwright" : "http"}, concurrency=${config.fetchConcurrency}`,
    );
    if (!config.apiKey) {
      console.error(
        "WARNING: API_KEY is not set. /v1/* endpoints are unauthenticated. Set API_KEY for production.",
      );
    }
  },
);
