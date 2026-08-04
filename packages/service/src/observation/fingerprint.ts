import { createHash } from "node:crypto";

const TRACKING_PARAMETERS = new Set([
  "fbclid",
  "gclid",
  "ref",
  "source",
  "utm_campaign",
  "utm_medium",
  "utm_source",
  "utm_term",
]);

export function normalizeUrl(value: string): string {
  const url = new URL(value.trim());
  url.protocol = url.protocol.toLowerCase();
  url.hostname = url.hostname.toLowerCase();
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAMETERS.has(key.toLowerCase())) url.searchParams.delete(key);
  }
  url.pathname = url.pathname.replace(/\/{2,}/g, "/").replace(/\/$/, "") || "/";
  return url.toString();
}

export function normalizeTopic(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function normalizeClaim(value: string): string {
  return normalizeTopic(value);
}

export function fingerprintTopic(value: string): string {
  return sha256(normalizeTopic(value));
}

export function fingerprintClaim(value: string): string {
  return sha256(normalizeClaim(value));
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
