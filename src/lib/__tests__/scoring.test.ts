import { describe, expect, it } from "vitest";
import { computeCalibrationMultiplier } from "@/lib/scoring/calibration";
import { determineRankingBand, scoreProduct } from "@/lib/scoring/engine";

describe("Product Intelligence 100-Point Scoring Engine", () => {
  it("awards Priority A (85-100) with 100% confidence when all verified & rising signals are strong", () => {
    const result = scoreProduct({
      name: "USB Rechargeable Electric Mini Garlic Chopper",
      category: "Kitchen Essentials",
      channel: "daily_blendd",
      currentPrice: 399,
      previousPrice: 549,
      mrp: 1199,
      discountPercentage: 66.7,
      rating: 4.6,
      reviewCount: 4500,
      availability: "in_stock",
      verifiedOrderCount: 950,
      verifiedOrderEvidence: "Flipkart Orders API",
      affiliateCommissionRate: 11,
      commissionVerified: true,
      imageUrl: "https://example.com/chopper.jpg",
      priceHistory: [
        { recordedAt: "2026-11-28T00:00:00Z", price: 549, mrp: 1199, discountPercentage: 54, availability: "in_stock" },
        { recordedAt: "2026-12-01T00:00:00Z", price: 399, mrp: 1199, discountPercentage: 66.7, availability: "in_stock" },
      ],
      trendHistory: [
        { recordedAt: "2026-11-28T00:00:00Z", overallScore: 76, popularityIndex: 72, trendVelocity: 0 },
        { recordedAt: "2026-12-01T00:00:00Z", overallScore: 88, popularityIndex: 92, trendVelocity: 12 },
      ],
    });

    expect(result.overallScore).toBeGreaterThanOrEqual(85);
    expect(result.rankingBand).toBe("Priority A");
    expect(result.dataConfidence).toBe(100);
    expect(result.trendDirection).toBe("rising");
    expect(result.unavailableMetrics).toHaveLength(0);
    expect(result.positiveSignals.length).toBeGreaterThan(0);
  });

  it("never fabricates missing metrics and reduces data confidence accurately", () => {
    const result = scoreProduct({
      name: "Simple Cotton Kurta",
      category: "Ethnic Wear",
      channel: "tara_trends",
      currentPrice: 799,
      previousPrice: null,
      mrp: null,
      discountPercentage: null,
      rating: null,
      reviewCount: null,
      availability: "unknown",
      verifiedOrderCount: null,
      verifiedOrderEvidence: null,
      affiliateCommissionRate: null,
      commissionVerified: false,
      imageUrl: null,
      priceHistory: [],
      trendHistory: [],
    });

    expect(result.dataConfidence).toBeLessThan(30);
    expect(result.unavailableMetrics).toContain("Verified sales/order evidence");
    expect(result.unavailableMetrics).toContain("Customer rating");
    expect(result.unavailableMetrics).toContain("Verified affiliate commission rate");
    expect(result.unavailableMetrics).toContain("Stock availability");
    expect(result.rankingBand).toBe("Excluded");

    const salesFactor = result.factorBreakdown.find((f) => f.key === "verified_sales_evidence");
    expect(salesFactor?.isAvailable).toBe(false);
    expect(salesFactor?.awardedPoints).toBeNull();
  });

  it("caps out-of-stock products below recommendation threshold", () => {
    const result = scoreProduct({
      name: "Viral Oil Dispenser Bottle",
      category: "Kitchen Essentials",
      channel: "daily_blendd",
      currentPrice: 299,
      previousPrice: 399,
      mrp: 799,
      discountPercentage: 62.5,
      rating: 4.5,
      reviewCount: 2500,
      availability: "out_of_stock",
      verifiedOrderCount: 500,
      verifiedOrderEvidence: "Report",
      affiliateCommissionRate: 10,
      commissionVerified: true,
      imageUrl: "https://example.com/oil.jpg",
      priceHistory: [],
      trendHistory: [
        { recordedAt: "2026-11-28T00:00:00Z", overallScore: 80, popularityIndex: 80, trendVelocity: 0 },
        { recordedAt: "2026-12-01T00:00:00Z", overallScore: 82, popularityIndex: 85, trendVelocity: 3 },
      ],
    });

    expect(result.overallScore).toBeLessThan(55);
    expect(result.rankingBand).toBe("Excluded");
    expect(result.negativeSignals).toContain("Currently out of stock — do not promote");
  });

  it("maps ranking bands deterministically", () => {
    expect(determineRankingBand(85)).toBe("Priority A");
    expect(determineRankingBand(70)).toBe("Priority B");
    expect(determineRankingBand(55)).toBe("Watchlist");
    expect(determineRankingBand(54.9)).toBe("Excluded");
  });

  it("calibrates multiplier from live non-demo performance records and ignores demo rows", () => {
    const demoOnly = computeCalibrationMultiplier(
      [
        {
          id: "d1",
          marketplace: "flipkart",
          channel: "daily_blendd",
          category: "Kitchen Essentials",
          periodStart: "2026-11-01",
          periodEnd: "2026-11-30",
          clicks: 500,
          orders: 50,
          cancellations: 2,
          grossCommissionInr: 4000,
          netEarningsInr: 3800,
          isDemo: true,
        },
      ],
      { marketplace: "flipkart", channel: "daily_blendd", category: "Kitchen Essentials" },
    );
    expect(demoOnly.multiplier).toBe(1.0);

    const highCancellationLive = computeCalibrationMultiplier(
      [
        {
          id: "l1",
          marketplace: "meesho",
          channel: "tara_trends",
          category: "Ethnic Wear",
          periodStart: "2026-11-01",
          periodEnd: "2026-11-30",
          clicks: 200,
          orders: 10,
          cancellations: 4,
          grossCommissionInr: 900,
          netEarningsInr: 500,
          isDemo: false,
        },
      ],
      { marketplace: "meesho", channel: "tara_trends", category: "Ethnic Wear" },
    );
    expect(highCancellationLive.multiplier).toBeLessThan(1.0);
  });
});
