// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EbayBrowseAdapter } from "@/lib/adapters/ebay-browse";
import { MeeshoAdapter } from "@/lib/adapters/meesho";
import { parseGoogleTrendsRssXml } from "@/lib/adapters/google-trends-rss";
import { acquireCronJobLock, releaseCronJobLock } from "@/lib/auth/job-lock";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { scoreProduct } from "@/lib/scoring/engine";
import { isSafeHttpsExternalUrl, sanitizeCsvText } from "@/lib/security/sanitize";

describe("Phase 5-9: Google Trends RSS, eBay Browse API, Security & Job Locks", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("parses Google Trends India RSS XML cleanly, deduplicates keywords, and strips unsafe URLs", () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss">
      <channel>
        <item>
          <title>Anarkali Kurti Set</title>
          <ht:approx_traffic>5000+</ht:approx_traffic>
          <pubDate>Wed, 02 Dec 2026 08:50:00 -0800</pubDate>
          <ht:news_item>
            <ht:news_item_title>Festive ethnic wear demand rises</ht:news_item_title>
            <ht:news_item_url>https://example.com/ethnic-trend</ht:news_item_url>
          </ht:news_item>
        </item>
        <item>
          <title>Anarkali Kurti Set</title>
          <ht:approx_traffic>1000+</ht:approx_traffic>
        </item>
        <item>
          <title>=HYPERLINK("http://evil") Kitchen Chopper</title>
          <ht:approx_traffic>2000+</ht:approx_traffic>
          <ht:news_item>
            <ht:news_item_title>Unsafe link test</ht:news_item_title>
            <ht:news_item_url>javascript:alert(1)</ht:news_item_url>
          </ht:news_item>
        </item>
      </channel>
    </rss>`;

    const parsed = parseGoogleTrendsRssXml(sampleXml, "IN");
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.keyword).toBe("Anarkali Kurti Set");
    expect(parsed[0]?.approxTrafficValue).toBe(5000);
    expect(parsed[0]?.matchedChannel).toBe("tara_trends");
    expect(parsed[0]?.newsUrl).toBe("https://example.com/ethnic-trend");
    expect(parsed[1]?.keyword).not.toMatch(/^=/);
    expect(parsed[1]?.newsUrl).toBeNull();
  });

  it("handles eBay Browse API unconfigured state and authenticated search mocking", async () => {
    vi.stubEnv("EBAY_CLIENT_ID", "");
    vi.stubEnv("EBAY_CLIENT_SECRET", "");
    const ebay = new EbayBrowseAdapter();
    expect(ebay.getRequirementsStatus().status).toBe("unconfigured");

    vi.stubEnv("EBAY_CLIENT_ID", "ebay_id");
    vi.stubEnv("EBAY_CLIENT_SECRET", "ebay_secret");

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "ebay_tok", expires_in: 3600 }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            itemSummaries: [
              {
                itemId: "v1|12345|0",
                title: "Foldable Kitchen Storage Rack",
                itemWebUrl: "https://www.ebay.com/itm/12345",
                price: { value: "899", currency: "INR" },
                categories: [{ categoryName: "Kitchen Storage" }],
              },
            ],
          }),
          { status: 200 },
        ),
      );

    const searchRes = await ebay.searchProducts("kitchen storage rack", 5);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(searchRes.ok).toBe(true);
    expect(searchRes.products).toHaveLength(1);
    expect(searchRes.products[0]?.currentPrice).toBe(899);
  });

  it("neutralizes CSV formula injection and rejects SSRF / non-HTTPS URLs", () => {
    expect(sanitizeCsvText("=CMD|'/C calc'!A0")).toBe("CMD|'/C calc'!A0");
    expect(sanitizeCsvText("+SUM(A1:A2)")).toBe("SUM(A1:A2)");
    expect(sanitizeCsvText("@IMPORTXML()")).toBe("IMPORTXML()");

    expect(isSafeHttpsExternalUrl("https://www.meesho.com/product/p/123")).toBe(true);
    expect(isSafeHttpsExternalUrl("http://www.meesho.com/product/p/123")).toBe(false);
    expect(isSafeHttpsExternalUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpsExternalUrl("https://127.0.0.1/admin")).toBe(false);
    expect(isSafeHttpsExternalUrl("https://192.168.1.10/feed")).toBe(false);
    expect(isSafeHttpsExternalUrl("https://user:pass@example.com")).toBe(false);

    const meesho = new MeeshoAdapter();
    const csv = [
      "external_product_id,name,category,product_url,current_price",
      "ID1,=1+1 Kitchen Chopper,Kitchen Essentials,https://www.meesho.com/chopper/p/1,299",
      "ID2,Bad SSRF Row,Kitchen Essentials,https://127.0.0.1/internal,299",
    ].join("\n");
    const parsed = meesho.parseCsvImport(csv);
    expect(parsed.validProducts).toHaveLength(1);
    expect(parsed.validProducts[0]?.name).toBe("1+1 Kitchen Chopper");
    expect(parsed.errors).toHaveLength(1);
  });

  it("prevents overlapping cron executions via acquireCronJobLock and enforces rate limits", () => {
    const first = acquireCronJobLock("test-cron-job", 60_000);
    expect(first.acquired).toBe(true);
    const second = acquireCronJobLock("test-cron-job", 60_000);
    expect(second.acquired).toBe(false);
    if (first.acquired) {
      releaseCronJobLock("test-cron-job", first.executionId);
    }
    const third = acquireCronJobLock("test-cron-job", 60_000);
    expect(third.acquired).toBe(true);
    if (third.acquired) {
      releaseCronJobLock("test-cron-job", third.executionId);
    }

    const r1 = checkRateLimit("unit-test-ip", { limit: 2, windowMs: 60_000 });
    const r2 = checkRateLimit("unit-test-ip", { limit: 2, windowMs: 60_000 });
    const r3 = checkRateLimit("unit-test-ip", { limit: 2, windowMs: 60_000 });
    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
  });

  it("reduces confidence for search_signal_only tier and enables RLS on trend_signals migration", () => {
    const searchSignalScore = scoreProduct({
      name: "Trending Kurti Search",
      category: "Ethnic Wear",
      channel: "tara_trends",
      currentPrice: 699,
      previousPrice: null,
      mrp: null,
      discountPercentage: null,
      rating: 4.3,
      reviewCount: 200,
      availability: "in_stock",
      verifiedOrderCount: null,
      verifiedOrderEvidence: null,
      affiliateCommissionRate: null,
      commissionVerified: false,
      imageUrl: null,
      priceHistory: [],
      trendHistory: [],
      sourceReliabilityTier: "search_signal_only",
    });

    expect(searchSignalScore.dataConfidence).toBeLessThan(35);

    const migration3 = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/migrations/0003_trend_signals_and_ebay.sql"),
      "utf8",
    );
    expect(migration3).toContain("alter table public.trend_signals enable row level security;");
  });
});
