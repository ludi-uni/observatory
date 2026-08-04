import type {
  ObservationBudget,
  ObservationDepth,
  ObservationIntent,
  ObservationProfile,
  ObserveRequest,
  SourcePolicy,
  FreshnessRequest,
} from "@observatory/types";

export interface ProfileConfigFile {
  profiles: Record<string, ObservationProfile>;
}

export interface ResolvedObservationOptions {
  profile: string;
  intent: ObservationIntent;
  depth: ObservationDepth;
  budget: ObservationBudget;
  sourcePolicy: SourcePolicy;
  freshness: FreshnessRequest;
  cacheTtlSeconds: number;
  summarizationMode: "brief" | "standard" | "detailed";
}

export type ObservationOptionOverrides = Pick<
  ObserveRequest,
  "intent" | "depth" | "budget" | "sourcePolicy" | "freshness"
>;
