import type { ProfileConfigFile } from "./types.js";

export const DEFAULT_PROFILE_CONFIG: ProfileConfigFile = {
  profiles: {
    default: {
      name: "default",
      description: "Backward-compatible standard observation",
      depth: "standard",
      summarizationMode: "standard",
    },
    doll_daily_interest: {
      name: "doll_daily_interest",
      description: "Low-cost candidate discovery profile",
      intent: "discover",
      depth: "shallow",
      languages: ["ja", "en"],
      freshness: { maxAgeSeconds: 604800 },
      budget: { maxSources: 8, maxFetches: 4, maxDurationMs: 20000 },
      sourcePolicy: {
        preferSourceTypes: ["official", "paper", "reputable_news"],
        allowSocial: false,
      },
    },
    doll_verify: {
      name: "doll_verify",
      description: "Deep primary-source verification profile",
      intent: "verify",
      depth: "deep",
      sourcePolicy: {
        minimumIndependentSources: 2,
        preferSourceTypes: ["official", "paper"],
      },
    },
  },
};
