import { readFile } from "node:fs/promises";
import type {
  ObservationBudget,
  ObservationDepth,
  ObservationIntent,
  ObservationProfile,
  ObserveRequest,
} from "@observatory/types";
import { ObservationError } from "../errors.js";
import { DEFAULT_PROFILE_CONFIG } from "./defaults.js";
import type { ProfileConfigFile, ResolvedObservationOptions } from "./types.js";

const intents = new Set<ObservationIntent>(["answer", "discover", "verify", "monitor"]);
const depths = new Set<ObservationDepth>(["metadata", "shallow", "standard", "deep"]);

export class ProfileRegistry {
  private readonly profiles: ReadonlyMap<string, ObservationProfile>;

  constructor(config: ProfileConfigFile = DEFAULT_PROFILE_CONFIG) {
    validateConfig(config);
    this.profiles = new Map(Object.entries(config.profiles));
  }

  static async fromFile(path: string): Promise<ProfileRegistry> {
    let raw: string;
    try {
      raw = await readFile(path, "utf8");
    } catch (error) {
      throw new ObservationError("INVALID_PROFILE", { cause: error });
    }

    try {
      return new ProfileRegistry(JSON.parse(raw) as ProfileConfigFile);
    } catch (error) {
      if (error instanceof ObservationError) throw error;
      throw new ObservationError("INVALID_PROFILE", { cause: error });
    }
  }

  resolve(name = "default"): ObservationProfile {
    const profile = this.profiles.get(name);
    if (!profile) {
      throw new ObservationError("PROFILE_NOT_FOUND");
    }
    return profile;
  }
}

export function mergeObservationOptions(
  profile: ObservationProfile,
  request: Pick<ObserveRequest, "intent" | "depth" | "budget" | "sourcePolicy" | "freshness">,
): ResolvedObservationOptions {
  return {
    profile: profile.name,
    intent: request.intent ?? profile.intent ?? "answer",
    depth: request.depth ?? profile.depth ?? "standard",
    budget: mergeObject(profile.budget, request.budget),
    sourcePolicy: mergeObject(profile.sourcePolicy, request.sourcePolicy),
    freshness: mergeObject(profile.freshness, request.freshness),
    cacheTtlSeconds: profile.cacheTtlSeconds ?? 7 * 24 * 60 * 60,
    summarizationMode: profile.summarizationMode ?? "standard",
  };
}

function mergeObject<T extends object>(base: T | undefined, override: T | undefined): T {
  return { ...(base ?? {}), ...(override ?? {}) } as T;
}

function validateConfig(config: ProfileConfigFile): void {
  if (!config || typeof config !== "object" || !config.profiles || typeof config.profiles !== "object") {
    throw new ObservationError("INVALID_PROFILE");
  }
  if (!config.profiles.default) {
    throw new ObservationError("INVALID_PROFILE");
  }
  for (const [key, profile] of Object.entries(config.profiles)) {
    if (!profile || profile.name !== key) throw new ObservationError("INVALID_PROFILE");
    if (profile.intent && !intents.has(profile.intent)) throw new ObservationError("INVALID_PROFILE");
    if (profile.depth && !depths.has(profile.depth)) throw new ObservationError("INVALID_PROFILE");
    validateNonNegative(profile.cacheTtlSeconds);
    validateBudget(profile.budget);
    if (profile.languages && profile.languages.some((language) => !language.trim())) {
      throw new ObservationError("INVALID_PROFILE");
    }
  }
}

function validateBudget(budget: ObservationBudget | undefined): void {
  if (!budget) return;
  validateNonNegative(budget.maxSources);
  validateNonNegative(budget.maxFetches);
  validateNonNegative(budget.maxDurationMs);
  validateNonNegative(budget.maxContentChars);
}

function validateNonNegative(value: number | undefined): void {
  if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
    throw new ObservationError("INVALID_PROFILE");
  }
}
