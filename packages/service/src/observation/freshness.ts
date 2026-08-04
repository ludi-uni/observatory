import type { FreshnessRequest, FreshnessResult, ObservationSource } from "@observatory/types";

const HISTORICAL_AGE_SECONDS = 365 * 24 * 60 * 60;

export function evaluateFreshness(
  sources: ObservationSource[],
  request: FreshnessRequest,
  now = new Date(),
): FreshnessResult {
  const dated = sources
    .map((source) => ({ source, date: source.publishedAt ? new Date(source.publishedAt) : undefined }))
    .filter(({ date }) => date && Number.isFinite(date.getTime()) && date.getTime() <= now.getTime());
  const unknownDateSourceCount = sources.length - dated.length;
  const maxAgeSeconds = request.maxAgeSeconds;
  const stale = dated.filter(({ date }) => {
    const age = (now.getTime() - (date as Date).getTime()) / 1000;
    return maxAgeSeconds !== undefined && age > maxAgeSeconds;
  });
  const historical = dated.filter(
    ({ date }) => (now.getTime() - (date as Date).getTime()) / 1000 > HISTORICAL_AGE_SECONDS,
  );
  let status: FreshnessResult["status"] = "unknown";
  if (dated.length > 0 && historical.length === dated.length) status = "historical";
  else if (dated.length > 0 && stale.length === 0 && unknownDateSourceCount === 0) status = "fresh";
  else if (stale.length > 0 && stale.length < dated.length) status = "mixed";
  else if (stale.length > 0 && unknownDateSourceCount === 0) status = "stale";
  else if (dated.length > 0 && unknownDateSourceCount > 0) status = "mixed";
  const dates = dated.map(({ date }) => (date as Date).toISOString()).sort();
  return {
    status,
    checkedAt: now.toISOString(),
    newestPublishedAt: dates.at(-1),
    oldestPublishedAt: dates.at(0),
    maxAgeSeconds,
    staleSourceCount: stale.length,
    unknownDateSourceCount,
  };
}
