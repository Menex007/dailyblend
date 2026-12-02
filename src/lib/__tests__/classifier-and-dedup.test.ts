import { describe, expect, it } from "vitest";
import { classifyProductChannel } from "@/lib/discovery/channel-classifier";
import { detectProductDuplicate, detectStaleProducts } from "@/lib/discovery/deduplicator";
import { buildDemoProducts } from "@/lib/demo/seed-data";

describe("Channel Classifier & Duplicate Detection", () => {
  it("routes fashion, ethnic wear, footwear, bags, and beauty to Tara Trends", () => {
    expect(
      classifyProductChannel({
        name: "Anouk Chikankari Cotton Kurti Set",
        category: "Ethnic Wear",
      }).channel,
    ).toBe("tara_trends");

    expect(
      classifyProductChannel({
        name: "Oxidised Jhumka Earrings & Choker Set",
        category: "Jewellery",
      }).channel,
    ).toBe("tara_trends");

    expect(
      classifyProductChannel({
        name: "Structured Faux Leather Tote Bag",
        category: "Bags",
      }).channel,
    ).toBe("tara_trends");
  });

  it("routes kitchen, cleaning, storage, gadgets, and home improvement to Daily Blendd", () => {
    expect(
      classifyProductChannel({
        name: "USB Rechargeable Mini Electric Garlic Chopper",
        category: "Kitchen Essentials",
      }).channel,
    ).toBe("daily_blendd");

    expect(
      classifyProductChannel({
        name: "Acrylic Rotating Makeup Organizer Box",
        category: "Storage & Organisation",
      }).channel,
    ).toBe("daily_blendd");

    expect(
      classifyProductChannel({
        name: "5-Tier Metal Shoe Rack for Entryway",
        category: "Storage & Organisation",
      }).channel,
    ).toBe("daily_blendd");

    expect(
      classifyProductChannel({
        name: "Rechargeable Lint Remover Fabric Shaver",
        category: "Cleaning Products",
      }).channel,
    ).toBe("daily_blendd");
  });

  it("flags unknown or ambiguous items for operator review", () => {
    const unknown = classifyProductChannel({
      name: "Industrial Hydraulic Valve Assembly",
      category: "Hardware",
    });
    expect(unknown.channel).toBeNull();
    expect(unknown.needsReview).toBe(true);
  });

  it("detects exact duplicates, price drops, and canonical URL matches", () => {
    const existing = buildDemoProducts();
    const target = existing[0]!;

    const unchanged = detectProductDuplicate(
      {
        externalProductId: target.externalProductId,
        marketplace: target.marketplace,
        name: target.name,
        category: target.category,
        subcategory: target.subcategory,
        imageUrl: target.imageUrl,
        productUrl: target.productUrl,
        currentPrice: target.currentPrice,
        previousPrice: target.previousPrice,
        mrp: target.mrp,
        discountPercentage: target.discountPercentage,
        rating: target.rating,
        reviewCount: target.reviewCount,
        availability: target.availability,
        variants: [],
        affiliateLink: target.affiliateLink,
        affiliateCommissionRate: target.affiliateCommissionRate,
        commissionVerified: target.commissionVerified,
        verifiedOrderCount: target.verifiedOrderCount,
        verifiedOrderEvidence: target.verifiedOrderEvidence,
        sourceAttribution: "Test",
        rawPayload: {},
      },
      existing,
    );
    expect(unchanged.action).toBe("skip_unchanged");

    const priceDropped = detectProductDuplicate(
      {
        externalProductId: target.externalProductId,
        marketplace: target.marketplace,
        name: target.name,
        category: target.category,
        subcategory: target.subcategory,
        imageUrl: target.imageUrl,
        productUrl: `${target.productUrl}?utm_source=test`,
        currentPrice: (target.currentPrice ?? 1000) - 150,
        previousPrice: null,
        mrp: target.mrp,
        discountPercentage: null,
        rating: target.rating,
        reviewCount: target.reviewCount,
        availability: target.availability,
        variants: [],
        affiliateLink: target.affiliateLink,
        affiliateCommissionRate: target.affiliateCommissionRate,
        commissionVerified: target.commissionVerified,
        verifiedOrderCount: target.verifiedOrderCount,
        verifiedOrderEvidence: target.verifiedOrderEvidence,
        sourceAttribution: "Test",
        rawPayload: {},
      },
      existing,
    );
    expect(priceDropped.action).toBe("update");
    expect(priceDropped.priceChanged).toBe(true);
  });

  it("identifies stale/outdated products beyond threshold hours", () => {
    const existing = buildDemoProducts();
    const staleNow = Date.now() + 30 * 3_600_000;
    const stale = detectStaleProducts(existing, 24, staleNow);
    expect(stale.length).toBe(existing.length);
  });
});
