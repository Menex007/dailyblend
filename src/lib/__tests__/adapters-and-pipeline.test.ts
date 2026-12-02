// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { FlipkartAdapter } from "@/lib/adapters/flipkart";
import { MeeshoAdapter } from "@/lib/adapters/meesho";
import { MyntraAdapter } from "@/lib/adapters/myntra";
import { runDiscoveryIngestionBatch } from "@/lib/discovery/pipeline";

describe("Marketplace Adapters & Discovery Ingestion Pipeline", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("reports missing Flipkart credentials honestly and falls back to CSV mode", async () => {
    vi.stubEnv("FLIPKART_AFFILIATE_ID", "");
    vi.stubEnv("FLIPKART_AFFILIATE_TOKEN", "");

    const adapter = new FlipkartAdapter();
    const status = adapter.getRequirementsStatus();
    expect(status.status).toBe("unconfigured");
    expect(status.missingRequirements.length).toBeGreaterThan(0);

    const check = await adapter.checkConnection();
    expect(check.ok).toBe(false);
    expect(check.status).toBe("unconfigured");
  });

  it("authenticates Flipkart search API when credentials are present and appends affid", async () => {
    vi.stubEnv("FLIPKART_AFFILIATE_ID", "fk_test_id");
    vi.stubEnv("FLIPKART_AFFILIATE_TOKEN", "fk_test_token");

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          products: [
            {
              productBaseInfoV1: {
                productId: "MOBTEST123",
                title: "Foldable Silicone Kitchen Strainer Basket",
                categoryPath: "Kitchen & Dining>Kitchen Tools",
                productUrl: "https://www.flipkart.com/silicone-strainer/p/mobtest123",
                maximumRetailPrice: { amount: 799 },
                flipkartSellingPrice: { amount: 349 },
                discountPercentage: 56,
                inStock: true,
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const adapter = new FlipkartAdapter();
    const res = await adapter.searchProducts("silicone strainer", 5);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.ok).toBe(true);
    expect(res.products).toHaveLength(1);
    expect(res.products[0]?.affiliateLink).toContain("affid=fk_test_id");
  });

  it("parses authorised Meesho & Myntra CSV rows and rejects invalid rows", () => {
    const meesho = new MeeshoAdapter();
    const myntra = new MyntraAdapter();

    const csv = [
      "external_product_id,name,category,product_url,current_price,mrp,rating,review_count,availability,verified_order_count",
      "MS-1,2-in-1 Oil Dispenser Spray Bottle,Kitchen Essentials,https://www.meesho.com/oil-dispenser/p/1,299,699,4.4,1200,in_stock,320",
      "MS-BAD,Missing Url Item,Kitchen Essentials,not-a-valid-url,199,399,4.1,50,in_stock,10",
    ].join("\n");

    const parsed = meesho.parseCsvImport(csv);
    expect(parsed.totalRows).toBe(2);
    expect(parsed.validProducts).toHaveLength(1);
    expect(parsed.errors).toHaveLength(1);

    const myntraLink = myntra.buildAffiliateLink("https://www.myntra.com/kurtis/123", "clan99");
    expect(myntraLink).toContain("utm_source=ugc_affiliate");
    expect(myntraLink).toContain("affiliateId=clan99");
  });

  it("ingests live products, records price changes, skips duplicates, and keeps isDemo=false", () => {
    const meesho = new MeeshoAdapter();
    const initialCsv = [
      "external_product_id,name,category,product_url,current_price,mrp,rating,review_count,availability,verified_order_count",
      "MS-LIVE-1,Electric Spin Scrubber Brush,Cleaning Products,https://www.meesho.com/scrubber/p/1,899,1999,4.3,900,in_stock,250",
    ].join("\n");

    const firstParse = meesho.parseCsvImport(initialCsv);
    const batch1 = runDiscoveryIngestionBatch({
      incoming: firstParse.validProducts,
      existingLiveProducts: [],
      performanceRecords: [],
    });

    expect(batch1.inserted).toBe(1);
    expect(batch1.upsertedProducts[0]?.isDemo).toBe(false);
    expect(batch1.upsertedProducts[0]?.channel).toBe("daily_blendd");
    expect(batch1.upsertedProducts[0]?.priceHistory).toHaveLength(1);

    // Re-ingest exact duplicate -> skipped
    const batch2 = runDiscoveryIngestionBatch({
      incoming: firstParse.validProducts,
      existingLiveProducts: batch1.upsertedProducts,
      performanceRecords: [],
    });
    expect(batch2.skippedDuplicate).toBe(1);
    expect(batch2.updated).toBe(0);

    // Re-ingest with price drop -> updates and appends priceHistory
    const dropCsv = [
      "external_product_id,name,category,product_url,current_price,mrp,rating,review_count,availability,verified_order_count",
      "MS-LIVE-1,Electric Spin Scrubber Brush,Cleaning Products,https://www.meesho.com/scrubber/p/1,749,1999,4.4,960,in_stock,290",
    ].join("\n");
    const dropParse = meesho.parseCsvImport(dropCsv);
    const batch3 = runDiscoveryIngestionBatch({
      incoming: dropParse.validProducts,
      existingLiveProducts: batch1.upsertedProducts,
      performanceRecords: [],
    });

    expect(batch3.updated).toBe(1);
    expect(batch3.priceChangesDetected).toBe(1);
    expect(batch3.upsertedProducts[0]?.previousPrice).toBe(899);
    expect(batch3.upsertedProducts[0]?.currentPrice).toBe(749);
    expect(batch3.upsertedProducts[0]?.priceHistory).toHaveLength(2);
  });
});
