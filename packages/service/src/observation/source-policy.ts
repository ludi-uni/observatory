import type { SourcePolicy, SourceType } from "@observatory/types";
import { normalizeUrl } from "./fingerprint.js";

export interface SourceClassification {
  sourceType: SourceType;
  reason: string;
  domain: string;
}

export interface PolicyDecision {
  allowed: boolean;
  reason: string;
  classification: SourceClassification;
}

export function classifySource(url: string, title = ""): SourceClassification {
  const parsed = new URL(url);
  const domain = parsed.hostname.toLowerCase();
  const lowerTitle = title.toLowerCase();
  if (domain.endsWith(".gov") || domain.endsWith(".go.jp") || domain.includes("government")) {
    return { sourceType: "government", reason: "government domain heuristic", domain };
  }
  if (domain.endsWith(".edu") || /arxiv|doi\.org|research|journal|paper/.test(domain + lowerTitle)) {
    return { sourceType: "paper", reason: "paper or academic heuristic", domain };
  }
  if (/^docs?\.|developer\.|learn\.|reference\./.test(domain) || /documentation|docs/.test(lowerTitle)) {
    return { sourceType: "documentation", reason: "documentation domain or title heuristic", domain };
  }
  if (/x\.com$|twitter\.com$|facebook\.com$|instagram\.com$|tiktok\.com$/.test(domain)) {
    return { sourceType: "social", reason: "social domain heuristic", domain };
  }
  if (/news|reuters|apnews|bbc|nytimes|nikkei/.test(domain)) {
    return { sourceType: "reputable_news", reason: "known news domain heuristic", domain };
  }
  if (/blog|medium\.com|substack\.com/.test(domain) || /blog/.test(lowerTitle)) {
    return { sourceType: "blog", reason: "blog domain or title heuristic", domain };
  }
  return { sourceType: "unknown", reason: "no matching source heuristic", domain };
}

export function filterSourceCandidate(url: string, policy: SourcePolicy): PolicyDecision {
  const classification = classifySource(url);
  const domain = classification.domain;
  if (matchesDomain(domain, policy.excludeDomains ?? [])) {
    return { allowed: false, reason: "domain excluded by source policy", classification };
  }
  if (!policy.allowSocial && classification.sourceType === "social") {
    return { allowed: false, reason: "social source disallowed by source policy", classification };
  }
  return { allowed: true, reason: "source policy allowed candidate", classification };
}

export function independentSourceKey(url: string): string {
  const hostname = new URL(normalizeUrl(url)).hostname.toLowerCase();
  const labels = hostname.split(".");
  return labels.length >= 2 ? labels.slice(-2).join(".") : hostname;
}

function matchesDomain(domain: string, patterns: string[]): boolean {
  return patterns.some((pattern) => {
    const normalized = pattern.toLowerCase().replace(/^\.+/, "");
    return domain === normalized || domain.endsWith(`.${normalized}`);
  });
}
