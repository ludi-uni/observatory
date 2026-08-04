import { z } from "zod";

export const observationBudgetSchema = z.object({
  maxSources: z.number().int().nonnegative().optional(),
  maxFetches: z.number().int().nonnegative().optional(),
  maxDurationMs: z.number().int().positive().optional(),
  maxContentChars: z.number().int().nonnegative().optional(),
});

export const sourcePolicySchema = z.object({
  preferDomains: z.array(z.string().min(1)).optional(),
  excludeDomains: z.array(z.string().min(1)).optional(),
  preferSourceTypes: z.array(z.enum(["official", "government", "paper", "documentation", "reputable_news", "social", "blog", "forum", "unknown"])).optional(),
  allowSocial: z.boolean().optional(),
  minimumIndependentSources: z.number().int().positive().optional(),
  requirePrimarySource: z.boolean().optional(),
});

export const contextSchema = z.object({
  consumer: z.string().max(256).optional(),
  agent: z.string().max(256).optional(),
  purpose: z.string().max(256).optional(),
  sessionId: z.string().max(256).optional(),
  correlationId: z.string().max(256).optional(),
  tags: z.array(z.string().max(256)).max(32).optional(),
  externalIds: z.array(z.string().max(256)).max(32).optional(),
});

export const seenSchema = z.object({
  observationIds: z.array(z.string()).optional(),
  sourceUrls: z.array(z.string().url()).optional(),
  externalIds: z.array(z.string()).optional(),
  fingerprints: z.array(z.string()).optional(),
});

export const observeSchema = {
  topic: z.string().min(1),
  profile: z.string().min(1).optional(),
  intent: z.enum(["answer", "discover", "verify", "monitor"]).optional(),
  depth: z.enum(["metadata", "shallow", "standard", "deep"]).optional(),
  budget: observationBudgetSchema.optional(),
  sourcePolicy: sourcePolicySchema.optional(),
  freshness: z.object({ maxAgeSeconds: z.number().nonnegative().optional(), since: z.string().optional(), until: z.string().optional(), requirePublishedAt: z.boolean().optional() }).optional(),
  context: contextSchema.optional(),
  seen: seenSchema.optional(),
};

export const observeChangesSchema = {
  ...observeSchema,
  baselineObservationId: z.string().optional(),
  baseline: z.literal("latest").optional(),
  since: z.string().optional(),
};

export const discoverSchema = {
  seeds: z.array(z.string().min(1)).min(1).max(20),
  since: z.string().optional(),
  until: z.string().optional(),
  profile: z.string().optional(),
  maxCandidates: z.number().int().positive().max(100).optional(),
  seen: seenSchema.optional(),
  context: contextSchema.optional(),
};

export const searchObservationsSchema = {
  query: z.string().optional(),
  topic: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  tags: z.array(z.string()).optional(),
  purpose: z.string().optional(),
  consumer: z.string().optional(),
  agent: z.string().optional(),
  sourceDomain: z.string().optional(),
  eventClusterId: z.string().optional(),
  minConfidence: z.number().min(0).max(1).optional(),
  status: z.enum(["complete", "partial", "failed"]).optional(),
  limit: z.number().int().positive().max(100).optional(),
  cursor: z.string().optional(),
};
