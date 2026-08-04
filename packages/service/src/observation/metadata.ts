import { parseHTML } from "linkedom";
import { normalizeUrl } from "./fingerprint.js";

export interface PublicationMetadata {
  canonicalUrl?: string;
  publishedAt?: string;
  updatedAt?: string;
  publishedAtSource?: string;
  updatedAtSource?: string;
}

export function extractPublicationMetadata(html: string, retrievedAt: Date): PublicationMetadata {
  const { document } = parseHTML(html);
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href");
  const published = firstDate(document, [
    ['meta[property="article:published_time"]', "content", "article:published_time"],
    ['meta[name="datePublished"]', "content", "datePublished"],
    ['meta[itemprop="datePublished"]', "content", "datePublished"],
    ["time[datetime]", "datetime", "time"],
  ], retrievedAt);
  const updated = firstDate(document, [
    ['meta[property="article:modified_time"]', "content", "article:modified_time"],
    ['meta[name="dateModified"]', "content", "dateModified"],
    ['meta[itemprop="dateModified"]', "content", "dateModified"],
  ], retrievedAt);

  for (const script of [...document.querySelectorAll('script[type="application/ld+json"]')]) {
    try {
      const value = JSON.parse(script.textContent ?? "") as Record<string, unknown>;
      const jsonPublished = validDate(value.datePublished, retrievedAt);
      const jsonUpdated = validDate(value.dateModified, retrievedAt);
      if (jsonPublished && !published.value) {
        published.value = jsonPublished;
        published.source = "json-ld:datePublished";
      }
      if (jsonUpdated && !updated.value) {
        updated.value = jsonUpdated;
        updated.source = "json-ld:dateModified";
      }
    } catch {
      // Invalid JSON-LD is metadata absence, not an observation failure.
    }
  }

  return {
    canonicalUrl: safeNormalize(canonical),
    publishedAt: published.value,
    updatedAt: updated.value,
    publishedAtSource: published.source,
    updatedAtSource: updated.source,
  };
}

function firstDate(
  document: { querySelector(selector: string): { getAttribute(name: string): string | null } | null },
  candidates: Array<[string, string, string]>,
  retrievedAt: Date,
): { value?: string; source?: string } {
  for (const [selector, attribute, source] of candidates) {
    const value = document.querySelector(selector)?.getAttribute(attribute);
    const valid = validDate(value, retrievedAt);
    if (valid) return { value: valid, source };
  }
  return {};
}

function validDate(value: unknown, retrievedAt: Date): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.getTime() > retrievedAt.getTime()) return undefined;
  return date.toISOString();
}

function safeNormalize(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return normalizeUrl(value);
  } catch {
    return undefined;
  }
}
