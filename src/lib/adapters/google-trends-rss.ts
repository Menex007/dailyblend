import { z } from "zod";
import { withRetry } from "@/lib/adapters/types";
import { classifyProductChannel } from "@/lib/discovery/channel-classifier";
import { isSafeHttpsExternalUrl, sanitizeCsvText } from "@/lib/security/sanitize";
import type { TrendSignalRecord } from "@/lib/types/domain";

const GeoCodeSchema = z.string().regex(/^[A-Z]{2}$/);

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&#39;", "'")
    .trim();
}

function extractTag(block: string, tagName: string): string | null {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i").exec(block);
  if (!match?.[1]) return null;
  return decodeXmlEntities(match[1]);
}

export function parseApproxTraffic(label: string | null): number {
  if (!label) return 0;
  const digits = label.replace(/[^0-9]/g, "");
  const num = Number(digits);
  return Number.isFinite(num) ? num : 0;
}

export function parseGoogleTrendsRssXml(xmlText: string, geo = "IN"): TrendSignalRecord[] {
  const validatedGeo = GeoCodeSchema.parse(geo.toUpperCase());
  const itemMatches = xmlText.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  const results: TrendSignalRecord[] = [];
  const seenKeywords = new Set<string>();

  for (const itemXml of itemMatches) {
    const rawTitle = extractTag(itemXml, "title");
    if (!rawTitle) continue;
    const keyword = sanitizeCsvText(rawTitle);
    if (!keyword) continue;

    const normalized = keyword.toLowerCase();
    if (seenKeywords.has(normalized)) continue;
    seenKeywords.add(normalized);

    const trafficLabel = extractTag(itemXml, "ht:approx_traffic") ?? "N/A";
    const pubDateRaw = extractTag(itemXml, "pubDate");
    const parsedTime = pubDateRaw ? Date.parse(pubDateRaw) : NaN;
    const observedAt = Number.isNaN(parsedTime) ? new Date().toISOString() : new Date(parsedTime).toISOString();

    const newsBlock = /<ht:news_item>[\s\S]*?<\/ht:news_item>/i.exec(itemXml)?.[0] ?? "";
    const newsHeadline = newsBlock ? extractTag(newsBlock, "ht:news_item_title") : null;
    const rawNewsUrl = newsBlock ? extractTag(newsBlock, "ht:news_item_url") : null;
    const newsUrl = rawNewsUrl && isSafeHttpsExternalUrl(rawNewsUrl) ? rawNewsUrl : null;

    const classification = classifyProductChannel({
      name: `${keyword} ${newsHeadline ?? ""}`,
      category: "Trending Search",
    });

    results.push({
      id: `gt-${validatedGeo}-${Buffer.from(normalized).toString("base64url").slice(0, 16)}`,
      geo: validatedGeo,
      keyword,
      approxTrafficLabel: trafficLabel,
      approxTrafficValue: parseApproxTraffic(trafficLabel),
      matchedChannel: classification.needsReview ? null : classification.channel,
      matchedCategory: classification.needsReview ? null : classification.matchedCategoryLabel,
      newsHeadline: newsHeadline ? sanitizeCsvText(newsHeadline) : null,
      newsUrl,
      sourceAttribution: `Google Trends Trending Now RSS (${validatedGeo}) — Search Signal Only`,
      observedAt,
      isDemo: false,
    });
  }

  return results;
}

export interface GoogleTrendsFetchResult {
  ok: boolean;
  signals: TrendSignalRecord[];
  message: string;
  alphaApiStatus: string;
  fetchedAt: string;
}

export async function fetchGoogleTrendsIndiaRss(geo = "IN"): Promise<GoogleTrendsFetchResult> {
  const validGeo = GeoCodeSchema.safeParse(geo.toUpperCase());
  const targetGeo = validGeo.success ? validGeo.data : "IN";
  const endpoint = `https://trends.google.com/trending/rss?geo=${targetGeo}`;
  const fetchedAt = new Date().toISOString();

  try {
    const { result: xmlText } = await withRetry(
      async () => {
        const res = await fetch(endpoint, {
          headers: {
            Accept: "application/rss+xml, application/xml, text/xml",
            "User-Agent": "TrendRadar/1.0 (Authorised RSS Reader)",
          },
          signal: AbortSignal.timeout(8000),
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error(`Google Trends RSS returned HTTP ${res.status}`);
        }
        return res.text();
      },
      { maxAttempts: 3, baseDelayMs: 400 },
    );

    const signals = parseGoogleTrendsRssXml(xmlText, targetGeo);
    return {
      ok: true,
      signals,
      message: `Fetched ${signals.length} live trending search signals for ${targetGeo}.`,
      alphaApiStatus:
        "Google Trends API (Alpha) is application-gated; using official public Trending Now RSS feed.",
      fetchedAt,
    };
  } catch (error) {
    return {
      ok: false,
      signals: [],
      message: error instanceof Error ? error.message : "Google Trends RSS fetch failed.",
      alphaApiStatus:
        "Google Trends API (Alpha) is application-gated; public RSS fallback encountered an error.",
      fetchedAt,
    };
  }
}
