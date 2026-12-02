import type { NormalizedCatalogProduct } from "@/lib/adapters/types";
import { classifyProductChannel } from "@/lib/discovery/channel-classifier";
import { detectProductDuplicate } from "@/lib/discovery/deduplicator";
import { computeCalibrationMultiplier } from "@/lib/scoring/calibration";
import { scoreProduct, type SourceReliabilityTier } from "@/lib/scoring/engine";
import type {
  AffiliatePerformanceRecord,
  ProductRecord,
  ScoringWeights,
} from "@/lib/types/domain";
import { canonicalizeProductUrl } from "@/lib/utils";

export interface IngestionBatchSummary {
  processed: number;
  inserted: number;
  updated: number;
  skippedDuplicate: number;
  priceChangesDetected: number;
  upsertedProducts: ProductRecord[];
}

export function runDiscoveryIngestionBatch(params: {
  incoming: NormalizedCatalogProduct[];
  existingLiveProducts: ProductRecord[];
  performanceRecords: AffiliatePerformanceRecord[];
  weights?: ScoringWeights;
}): IngestionBatchSummary {
  const nowIso = new Date().toISOString();
  const workingList = [...params.existingLiveProducts];
  const upsertedProducts: ProductRecord[] = [];

  let inserted = 0;
  let updated = 0;
  let skippedDuplicate = 0;
  let priceChangesDetected = 0;

  for (const item of params.incoming) {
    const dedup = detectProductDuplicate(item, workingList);

    if (dedup.action === "skip_unchanged") {
      skippedDuplicate += 1;
      continue;
    }

    const existing = dedup.matchedProductId
      ? workingList.find((p) => p.id === dedup.matchedProductId)
      : undefined;

    const classification = classifyProductChannel({
      name: item.name,
      category: item.category,
      subcategory: item.subcategory,
    });

    const channel = existing?.channel ?? classification.channel;
    const calibration = computeCalibrationMultiplier(params.performanceRecords, {
      marketplace: item.marketplace,
      channel,
      category: item.category,
    });

    const currentPrice = item.currentPrice ?? existing?.currentPrice ?? null;
    const previousPrice =
      dedup.priceChanged && existing?.currentPrice !== null && existing?.currentPrice !== undefined
        ? existing.currentPrice
        : (item.previousPrice ?? existing?.previousPrice ?? null);
    const mrp = item.mrp ?? existing?.mrp ?? null;
    const discountPercentage =
      item.discountPercentage ??
      (mrp && currentPrice && mrp > currentPrice
        ? Number((((mrp - currentPrice) / mrp) * 100).toFixed(1))
        : existing?.discountPercentage ?? null);

    const priceHistory = [...(existing?.priceHistory ?? [])];
    if (currentPrice !== null && (dedup.action === "insert" || dedup.priceChanged)) {
      if (dedup.priceChanged) priceChangesDetected += 1;
      priceHistory.push({
        recordedAt: nowIso,
        price: currentPrice,
        mrp,
        discountPercentage,
        availability: item.availability,
      });
    }

    const sourceReliabilityTier: SourceReliabilityTier = item.sourceAttribution
      .toLowerCase()
      .includes("api")
      ? "official_api"
      : item.sourceAttribution.toLowerCase().includes("manual")
        ? "manual_entry"
        : "authorised_csv";

    const provisionalScore = scoreProduct({
      name: item.name,
      category: item.category,
      subcategory: item.subcategory ?? null,
      channel,
      currentPrice,
      previousPrice,
      mrp,
      discountPercentage,
      rating: item.rating ?? existing?.rating ?? null,
      reviewCount: item.reviewCount ?? existing?.reviewCount ?? null,
      availability: item.availability !== "unknown" ? item.availability : (existing?.availability ?? "unknown"),
      verifiedOrderCount: item.verifiedOrderCount ?? existing?.verifiedOrderCount ?? null,
      verifiedOrderEvidence: item.verifiedOrderEvidence ?? existing?.verifiedOrderEvidence ?? null,
      affiliateCommissionRate: item.affiliateCommissionRate ?? existing?.affiliateCommissionRate ?? null,
      commissionVerified: item.commissionVerified || (existing?.commissionVerified ?? false),
      imageUrl: item.imageUrl ?? existing?.imageUrl ?? null,
      priceHistory,
      trendHistory: existing?.trendHistory ?? [],
      calibrationMultiplier: calibration.multiplier,
      sourceReliabilityTier,
      weights: params.weights,
    });

    const prevTrend = existing?.trendHistory[existing.trendHistory.length - 1];
    const trendVelocity = prevTrend
      ? Number((provisionalScore.overallScore - prevTrend.overallScore).toFixed(1))
      : 0;

    const trendHistory = [
      ...(existing?.trendHistory ?? []),
      {
        recordedAt: nowIso,
        overallScore: provisionalScore.overallScore,
        popularityIndex: null,
        trendVelocity,
      },
    ];

    const finalScore = scoreProduct({
      name: item.name,
      category: item.category,
      subcategory: item.subcategory ?? null,
      channel,
      currentPrice,
      previousPrice,
      mrp,
      discountPercentage,
      rating: item.rating ?? existing?.rating ?? null,
      reviewCount: item.reviewCount ?? existing?.reviewCount ?? null,
      availability: item.availability !== "unknown" ? item.availability : (existing?.availability ?? "unknown"),
      verifiedOrderCount: item.verifiedOrderCount ?? existing?.verifiedOrderCount ?? null,
      verifiedOrderEvidence: item.verifiedOrderEvidence ?? existing?.verifiedOrderEvidence ?? null,
      affiliateCommissionRate: item.affiliateCommissionRate ?? existing?.affiliateCommissionRate ?? null,
      commissionVerified: item.commissionVerified || (existing?.commissionVerified ?? false),
      imageUrl: item.imageUrl ?? existing?.imageUrl ?? null,
      priceHistory,
      trendHistory,
      calibrationMultiplier: calibration.multiplier,
      sourceReliabilityTier,
      weights: params.weights,
    });

    const record: ProductRecord = {
      id: existing?.id ?? `${item.marketplace}-${item.externalProductId}`,
      externalProductId: item.externalProductId,
      marketplace: item.marketplace,
      channel,
      needsChannelReview: existing ? existing.needsChannelReview : classification.needsReview,
      name: item.name,
      category: item.category,
      subcategory: item.subcategory ?? existing?.subcategory ?? null,
      imageUrl: item.imageUrl ?? existing?.imageUrl ?? null,
      productUrl: item.productUrl,
      canonicalUrl: canonicalizeProductUrl(item.productUrl),
      currentPrice,
      previousPrice,
      mrp,
      discountPercentage,
      rating: item.rating ?? existing?.rating ?? null,
      reviewCount: item.reviewCount ?? existing?.reviewCount ?? null,
      availability: item.availability !== "unknown" ? item.availability : (existing?.availability ?? "unknown"),
      variants:
        item.variants.length > 0
          ? item.variants.map((v) => ({
              id: v.externalVariantId,
              title: v.title,
              price: v.price ?? null,
              availability: v.availability,
              attributes: v.attributes,
            }))
          : (existing?.variants ?? []),
      firstDiscoveredAt: existing?.firstDiscoveredAt ?? nowIso,
      lastUpdatedAt: nowIso,
      priceHistory,
      trendHistory,
      affiliateLink: item.affiliateLink ?? existing?.affiliateLink ?? null,
      affiliateCommissionRate: item.affiliateCommissionRate ?? existing?.affiliateCommissionRate ?? null,
      commissionVerified: item.commissionVerified || (existing?.commissionVerified ?? false),
      verifiedOrderCount: item.verifiedOrderCount ?? existing?.verifiedOrderCount ?? null,
      verifiedOrderEvidence: item.verifiedOrderEvidence ?? existing?.verifiedOrderEvidence ?? null,
      sourceAttribution: item.sourceAttribution,
      isDemo: false, // Live ingestion NEVER creates demo rows
      isArchived: existing?.isArchived ?? false,
      isStale: false,
      score: finalScore,
    };

    if (dedup.action === "insert") {
      inserted += 1;
      workingList.push(record);
    } else {
      updated += 1;
      const idx = workingList.findIndex((p) => p.id === record.id);
      if (idx >= 0) workingList[idx] = record;
    }

    upsertedProducts.push(record);
  }

  return {
    processed: params.incoming.length,
    inserted,
    updated,
    skippedDuplicate,
    priceChangesDetected,
    upsertedProducts,
  };
}
