import { fetchGoogleTrendsIndiaRss, type GoogleTrendsFetchResult } from "@/lib/adapters/google-trends-rss";
import { getAllRequirementsStatus, getMarketplaceAdapter } from "@/lib/adapters/registry";
import type { NormalizedCatalogProduct } from "@/lib/adapters/types";
import {
  buildDemoAffiliatePerformance,
  buildDemoMarketplaceHealth,
  buildDemoProducts,
  buildDemoPromotionQueue,
} from "@/lib/demo/seed-data";
import { detectStaleProducts } from "@/lib/discovery/deduplicator";
import { runDiscoveryIngestionBatch, type IngestionBatchSummary } from "@/lib/discovery/pipeline";
import { generateVideoConceptDraft } from "@/lib/promotion/concept-generator";
import { computeCalibrationMultiplier } from "@/lib/scoring/calibration";
import { scoreProduct } from "@/lib/scoring/engine";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { isDemoSandboxAllowed, isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  DEFAULT_SCORING_WEIGHTS,
  type AffiliatePerformanceRecord,
  type ChannelSlug,
  type MarketplaceHealth,
  type MarketplaceSlug,
  type ProductRecord,
  type PromotionQueueItem,
  type PromotionStatus,
  type ScoringWeights,
  type TrendSignalRecord,
} from "@/lib/types/domain";
import { isFreshWithinHours } from "@/lib/utils";

export interface SyncJobRecord {
  id: string;
  jobType: string;
  marketplace: MarketplaceSlug | "all";
  triggeredBy: string;
  status: "queued" | "running" | "succeeded" | "failed" | "partial";
  itemsProcessed: number;
  itemsCreated: number;
  itemsUpdated: number;
  itemsSkippedDuplicate: number;
  itemsRejected: number;
  errorSummary: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface WorkspaceSnapshot {
  mode: "supabase_live" | "local_live" | "demo_sandbox";
  generatedAtMs: number;
  supabaseConfigured: boolean;
  demoSandboxAllowed: boolean;
  products: ProductRecord[];
  promotions: PromotionQueueItem[];
  performance: AffiliatePerformanceRecord[];
  marketplaceHealth: MarketplaceHealth[];
  trendSignals: TrendSignalRecord[];
  trendsLastSyncedAt: string | null;
  trendsStatusMessage: string;
  recentJobs: SyncJobRecord[];
  scoringWeights: ScoringWeights;
}

interface LocalLiveMemoryStore {
  liveProducts: ProductRecord[];
  livePromotions: PromotionQueueItem[];
  livePerformance: AffiliatePerformanceRecord[];
  liveTrendSignals: TrendSignalRecord[];
  trendsLastSyncedAt: string | null;
  trendsStatusMessage: string;
  demoPromotions: PromotionQueueItem[];
  archivedProductIds: Set<string>;
  rejectedCounts: Record<MarketplaceSlug, number>;
  jobs: SyncJobRecord[];
  logs: Array<{
    id: string;
    marketplace: MarketplaceSlug;
    level: "info" | "warn" | "error";
    message: string;
    createdAt: string;
  }>;
  scoringWeights: ScoringWeights;
  demoModeSelected: boolean;
}

const globalForStore = globalThis as unknown as {
  __trendRadarStore?: LocalLiveMemoryStore;
};

function getMemoryStore(): LocalLiveMemoryStore {
  if (!globalForStore.__trendRadarStore) {
    const demoProducts = buildDemoProducts();
    globalForStore.__trendRadarStore = {
      liveProducts: [],
      livePromotions: [],
      livePerformance: [],
      liveTrendSignals: [],
      trendsLastSyncedAt: null,
      trendsStatusMessage: "Google Trends India RSS ready (run sync or wait for 2h cron).",
      demoPromotions: buildDemoPromotionQueue(demoProducts),
      archivedProductIds: new Set<string>(),
      rejectedCounts: { flipkart: 0, meesho: 0, myntra: 0, ebay: 0 },
      jobs: [],
      logs: [],
      scoringWeights: { ...DEFAULT_SCORING_WEIGHTS },
      demoModeSelected: false,
    };
  }
  return globalForStore.__trendRadarStore;
}

const QUOTA_NOTES: Record<MarketplaceSlug, string> = {
  flipkart: "Official Affiliate API (legacy credentials) or authorised CSV fallback.",
  meesho: "No public API; authorised Creator Club / Supplier Panel CSV imports only.",
  myntra: "Mobile-app-only Ultimate Glam Clan; authorised CSV/manual imports only.",
  ebay: "Requires approved eBay Partner / Application Growth Check (5,000/day default is gated).",
};

export function recordRejectedRows(marketplace: MarketplaceSlug, count: number): void {
  if (count <= 0) return;
  const store = getMemoryStore();
  store.rejectedCounts[marketplace] = (store.rejectedCounts[marketplace] ?? 0) + count;
}

export async function getWorkspaceSnapshot(
  options: { includeDemo?: boolean; useServiceRole?: boolean } = {},
): Promise<WorkspaceSnapshot> {
  const supabaseReady = isSupabaseConfigured();
  const demoAllowed = isDemoSandboxAllowed();
  const store = getMemoryStore();

  if (supabaseReady) {
    const dbClient = options.useServiceRole
      ? createServiceRoleClient()
      : await createServerSupabaseClient();

    if (dbClient) {
      const [
        { data: prodRows },
        { data: promoRows },
        { data: perfRows },
        { data: connRows },
        { data: jobRows },
        { data: trendRows },
      ] = await Promise.all([
        dbClient
          .from("products")
          .select(
            "*, marketplace:marketplaces(slug), channel:channels(slug), product_scores(*), product_prices(*), product_trend_snapshots(*), product_variants(*), affiliate_links(*)",
          )
          .eq("is_demo", false)
          .order("last_updated_at", { ascending: false })
          .limit(250),
        dbClient
          .from("promotion_queue")
          .select("*, product:products(name, marketplace:marketplaces(slug)), channel:channels(slug), promotion_performance(*)")
          .eq("is_demo", false)
          .order("updated_at", { ascending: false }),
        dbClient
          .from("affiliate_performance")
          .select("*, marketplace:marketplaces(slug)")
          .eq("is_demo", false)
          .order("period_end", { ascending: false }),
        dbClient.from("marketplace_connections").select("*, marketplace:marketplaces(slug, name)"),
        dbClient
          .from("discovery_jobs")
          .select("*, marketplace:marketplaces(slug)")
          .order("started_at", { ascending: false })
          .limit(20),
        dbClient
          .from("trend_signals")
          .select("*")
          .eq("is_demo", false)
          .order("observed_at", { ascending: false })
          .limit(40),
      ]);

      const mappedProducts: ProductRecord[] = (prodRows ?? []).map((row) => {
        const marketplaceSlug = ((row.marketplace as { slug?: string } | null)?.slug ?? "flipkart") as MarketplaceSlug;
        const channelSlug = ((row.channel as { slug?: string } | null)?.slug ?? null) as ChannelSlug | null;
        const rawScores = Array.isArray(row.product_scores) ? row.product_scores[0] : row.product_scores;
        const priceHistory = ((row.product_prices ?? []) as Array<Record<string, unknown>>)
          .map((p) => ({
            recordedAt: String(p.recorded_at ?? row.last_updated_at),
            price: Number(p.price ?? 0),
            mrp: p.mrp !== null && p.mrp !== undefined ? Number(p.mrp) : null,
            discountPercentage:
              p.discount_percentage !== null && p.discount_percentage !== undefined
                ? Number(p.discount_percentage)
                : null,
            availability: (p.availability as ProductRecord["availability"]) ?? "unknown",
          }))
          .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));

        const trendHistory = ((row.product_trend_snapshots ?? []) as Array<Record<string, unknown>>)
          .map((t) => ({
            recordedAt: String(t.recorded_at ?? row.last_updated_at),
            overallScore: Number(t.overall_score ?? 0),
            popularityIndex:
              t.popularity_index !== null && t.popularity_index !== undefined
                ? Number(t.popularity_index)
                : null,
            trendVelocity: Number(t.trend_velocity ?? 0),
          }))
          .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));

        const primaryAff = Array.isArray(row.affiliate_links) ? row.affiliate_links[0] : undefined;
        const computedFallback = scoreProduct({
          name: String(row.name),
          category: String(row.raw_category ?? "Uncategorized"),
          subcategory: row.raw_subcategory ? String(row.raw_subcategory) : null,
          channel: channelSlug,
          currentPrice: row.current_price !== null ? Number(row.current_price) : null,
          previousPrice: row.previous_price !== null ? Number(row.previous_price) : null,
          mrp: row.mrp !== null ? Number(row.mrp) : null,
          discountPercentage: row.discount_percentage !== null ? Number(row.discount_percentage) : null,
          rating: row.rating !== null ? Number(row.rating) : null,
          reviewCount: row.review_count !== null ? Number(row.review_count) : null,
          availability: (row.availability as ProductRecord["availability"]) ?? "unknown",
          verifiedOrderCount: row.verified_order_count !== null ? Number(row.verified_order_count) : null,
          verifiedOrderEvidence: row.verified_order_evidence ? String(row.verified_order_evidence) : null,
          affiliateCommissionRate:
            row.verified_commission_rate !== null ? Number(row.verified_commission_rate) : null,
          commissionVerified: Boolean(primaryAff?.commission_verified ?? row.verified_commission_rate !== null),
          imageUrl: row.image_url ? String(row.image_url) : null,
          priceHistory,
          trendHistory,
        });

        return {
          id: String(row.id),
          externalProductId: String(row.external_product_id),
          marketplace: marketplaceSlug,
          channel: channelSlug,
          needsChannelReview: Boolean(row.needs_channel_review),
          name: String(row.name),
          category: String(row.raw_category ?? "Uncategorized"),
          subcategory: row.raw_subcategory ? String(row.raw_subcategory) : null,
          imageUrl: row.image_url ? String(row.image_url) : null,
          productUrl: String(row.product_url),
          canonicalUrl: String(row.canonical_url),
          currentPrice: row.current_price !== null ? Number(row.current_price) : null,
          previousPrice: row.previous_price !== null ? Number(row.previous_price) : null,
          mrp: row.mrp !== null ? Number(row.mrp) : null,
          discountPercentage: row.discount_percentage !== null ? Number(row.discount_percentage) : null,
          rating: row.rating !== null ? Number(row.rating) : null,
          reviewCount: row.review_count !== null ? Number(row.review_count) : null,
          availability: (row.availability as ProductRecord["availability"]) ?? "unknown",
          variants: ((row.product_variants ?? []) as Array<Record<string, unknown>>).map((v) => ({
            id: String(v.id),
            title: String(v.title ?? "Default"),
            price: v.price !== null && v.price !== undefined ? Number(v.price) : null,
            availability: (v.availability as ProductRecord["availability"]) ?? "unknown",
            attributes: (v.attributes as Record<string, string>) ?? {},
          })),
          firstDiscoveredAt: String(row.first_discovered_at),
          lastUpdatedAt: String(row.last_updated_at),
          priceHistory,
          trendHistory,
          affiliateLink: primaryAff?.affiliate_url ? String(primaryAff.affiliate_url) : null,
          affiliateCommissionRate:
            row.verified_commission_rate !== null ? Number(row.verified_commission_rate) : null,
          commissionVerified: Boolean(primaryAff?.commission_verified ?? false),
          verifiedOrderCount: row.verified_order_count !== null ? Number(row.verified_order_count) : null,
          verifiedOrderEvidence: row.verified_order_evidence ? String(row.verified_order_evidence) : null,
          sourceAttribution: String(row.source_attribution),
          isDemo: false,
          isArchived: Boolean(row.is_archived),
          isStale: Boolean(row.is_stale),
          score: rawScores
            ? {
                overallScore: Number(rawScores.overall_score),
                rankingBand: rawScores.ranking_band,
                dataConfidence: Number(rawScores.data_confidence),
                trendDirection: rawScores.trend_direction,
                scoreDelta: Number(rawScores.score_delta ?? 0),
                factorBreakdown: rawScores.factor_breakdown ?? computedFallback.factorBreakdown,
                verifiedFacts: rawScores.verified_facts ?? [],
                estimatedIndicators: rawScores.estimated_indicators ?? [],
                unavailableMetrics: rawScores.unavailable_metrics ?? [],
                positiveSignals: rawScores.positive_signals ?? [],
                negativeSignals: rawScores.negative_signals ?? [],
                explanation: String(rawScores.explanation ?? computedFallback.explanation),
                calibrationMultiplier: Number(rawScores.calibration_multiplier ?? 1),
              }
            : computedFallback,
        };
      });

      const wantDemo = Boolean(
        (options.includeDemo ?? store.demoModeSelected) && demoAllowed && mappedProducts.length === 0,
      );

      if (!wantDemo) {
        const reqs = getAllRequirementsStatus();
        const health: MarketplaceHealth[] = reqs.map((req) => {
          const dbConn = (connRows ?? []).find(
            (c) => ((c.marketplace as { slug?: string } | null)?.slug ?? "") === req.marketplace,
          );
          const mpProducts = mappedProducts.filter((p) => p.marketplace === req.marketplace);
          const lastOk = dbConn?.last_successful_sync_at ? String(dbConn.last_successful_sync_at) : null;
          const latestObs = mpProducts[0]?.lastUpdatedAt ?? (dbConn?.latest_observation_at ? String(dbConn.latest_observation_at) : null);
          const sla = Number(dbConn?.freshness_sla_hours ?? (req.supportsApi ? 2 : 6));
          return {
            marketplace: req.marketplace,
            displayName: req.displayName,
            status: (dbConn?.status as MarketplaceHealth["status"]) ?? req.status,
            authMode: (dbConn?.auth_mode as MarketplaceHealth["authMode"]) ?? req.authMode,
            lastSuccessfulSyncAt: lastOk,
            lastAttemptedSyncAt: dbConn?.last_attempted_sync_at ? String(dbConn.last_attempted_sync_at) : null,
            latestObservationAt: latestObs,
            freshnessSlaHours: sla,
            isFresh: isFreshWithinHours(lastOk ?? latestObs, sla),
            reliabilityScore: Number(dbConn?.reliability_score ?? (req.status === "csv_only" ? 100 : 0)),
            consecutiveFailures: Number(dbConn?.consecutive_failures ?? 0),
            importedProductsCount: Number(dbConn?.imported_products_count ?? mpProducts.length),
            rejectedRecordsCount: Number(dbConn?.rejected_records_count ?? store.rejectedCounts[req.marketplace] ?? 0),
            verifiedPriceCount: Number(
              dbConn?.verified_price_count ?? mpProducts.filter((p) => p.currentPrice !== null).length,
            ),
            quotaNote: QUOTA_NOTES[req.marketplace],
            missingRequirements: req.missingRequirements,
            lastErrorMessage: dbConn?.last_error_message ? String(dbConn.last_error_message) : null,
            recentLogs: [],
          };
        });

        const promotions: PromotionQueueItem[] = (promoRows ?? []).map((p) => {
          const perf = Array.isArray(p.promotion_performance) ? p.promotion_performance[0] : undefined;
          const productMeta = p.product as { name?: string; marketplace?: { slug?: string } } | null;
          const channelMeta = p.channel as { slug?: string } | null;
          return {
            id: String(p.id),
            productId: String(p.product_id),
            productName: String(productMeta?.name ?? "Product"),
            marketplace: (productMeta?.marketplace?.slug ?? "flipkart") as MarketplaceSlug,
            channel: (channelMeta?.slug ?? "daily_blendd") as ChannelSlug,
            status: p.status as PromotionStatus,
            videoConcept: String(p.video_concept ?? ""),
            videoHook: String(p.video_hook ?? ""),
            videoStructure: Array.isArray(p.video_structure) ? (p.video_structure as string[]) : [],
            productBenefits: Array.isArray(p.product_benefits) ? (p.product_benefits as string[]) : [],
            captionDraft: String(p.caption_draft ?? ""),
            hashtags: Array.isArray(p.hashtags) ? (p.hashtags as string[]) : [],
            callToAction: String(p.call_to_action ?? ""),
            affiliateLink: p.affiliate_link ? String(p.affiliate_link) : null,
            needsPhysicalDemo: Boolean(p.needs_physical_demo),
            complianceVerified: Boolean(p.compliance_verified),
            complianceNotes: String(p.compliance_notes ?? ""),
            scheduledPublishAt: p.scheduled_publish_at ? String(p.scheduled_publish_at) : null,
            publishedAt: p.published_at ? String(p.published_at) : null,
            views: Number(perf?.views ?? 0),
            linkClicks: Number(perf?.link_clicks ?? 0),
            conversions: Number(perf?.conversions ?? 0),
            revenueInr: Number(perf?.revenue_inr ?? 0),
            isDemo: false,
            updatedAt: String(p.updated_at),
          };
        });

        const performance: AffiliatePerformanceRecord[] = (perfRows ?? []).map((r) => ({
          id: String(r.id),
          marketplace: ((r.marketplace as { slug?: string } | null)?.slug ?? "flipkart") as MarketplaceSlug,
          channel: "daily_blendd",
          category: "General",
          periodStart: String(r.period_start),
          periodEnd: String(r.period_end),
          clicks: Number(r.clicks ?? 0),
          orders: Number(r.orders ?? 0),
          cancellations: Number(r.cancellations ?? 0),
          grossCommissionInr: Number(r.gross_commission ?? 0),
          netEarningsInr: Number(r.net_earnings ?? 0),
          isDemo: false,
        }));

        const recentJobs: SyncJobRecord[] = (jobRows ?? []).map((j) => ({
          id: String(j.id),
          jobType: String(j.job_type),
          marketplace: ((j.marketplace as { slug?: string } | null)?.slug ?? "all") as MarketplaceSlug | "all",
          triggeredBy: String(j.triggered_by),
          status: j.status,
          itemsProcessed: Number(j.items_processed ?? 0),
          itemsCreated: Number(j.items_created ?? 0),
          itemsUpdated: Number(j.items_updated ?? 0),
          itemsSkippedDuplicate: Number(j.items_skipped_duplicate ?? 0),
          itemsRejected: Number(j.items_rejected ?? 0),
          errorSummary: j.error_summary ? String(j.error_summary) : null,
          startedAt: String(j.started_at),
          completedAt: j.completed_at ? String(j.completed_at) : null,
        }));

        const trendSignals: TrendSignalRecord[] = (trendRows ?? []).map((t) => ({
          id: String(t.id),
          geo: String(t.geo ?? "IN"),
          keyword: String(t.keyword),
          approxTrafficLabel: String(t.approx_traffic_label ?? "N/A"),
          approxTrafficValue: Number(t.approx_traffic_value ?? 0),
          matchedChannel: (t.matched_channel as ChannelSlug | null) ?? null,
          matchedCategory: t.matched_category ? String(t.matched_category) : null,
          newsHeadline: t.news_headline ? String(t.news_headline) : null,
          newsUrl: t.news_url ? String(t.news_url) : null,
          sourceAttribution: String(t.source_attribution),
          observedAt: String(t.observed_at),
          isDemo: false,
        }));

        return {
          mode: "supabase_live",
          generatedAtMs: Date.now(),
          supabaseConfigured: true,
          demoSandboxAllowed: demoAllowed,
          products: mappedProducts,
          promotions,
          performance,
          marketplaceHealth: health,
          trendSignals,
          trendsLastSyncedAt: trendSignals[0]?.observedAt ?? store.trendsLastSyncedAt,
          trendsStatusMessage:
            trendSignals.length > 0
              ? `Live Google Trends India RSS active (${trendSignals.length} observed signals).`
              : store.trendsStatusMessage,
          recentJobs,
          scoringWeights: store.scoringWeights,
        };
      }
    }
  }

  const useDemo = (options.includeDemo ?? store.demoModeSelected) && demoAllowed;

  if (useDemo) {
    const demoProducts = buildDemoProducts().map((p) => ({
      ...p,
      isArchived: store.archivedProductIds.has(p.id),
    }));
    return {
      mode: "demo_sandbox",
      generatedAtMs: Date.now(),
      supabaseConfigured: supabaseReady,
      demoSandboxAllowed: demoAllowed,
      products: demoProducts,
      promotions: store.demoPromotions,
      performance: buildDemoAffiliatePerformance(),
      marketplaceHealth: buildDemoMarketplaceHealth(),
      trendSignals: store.liveTrendSignals,
      trendsLastSyncedAt: store.trendsLastSyncedAt,
      trendsStatusMessage: store.trendsStatusMessage,
      recentJobs: store.jobs,
      scoringWeights: store.scoringWeights,
    };
  }

  const reqs = getAllRequirementsStatus();
  const health: MarketplaceHealth[] = reqs.map((req) => {
    const mpLogs = store.logs.filter((l) => l.marketplace === req.marketplace).slice(0, 8);
    const mpProducts = store.liveProducts.filter((p) => p.marketplace === req.marketplace);
    const lastSuccess = mpLogs.find((l) => l.level === "info")?.createdAt ?? null;
    const latestObs = mpProducts[0]?.lastUpdatedAt ?? null;
    const sla = req.supportsApi ? 2 : 6;
    return {
      marketplace: req.marketplace,
      displayName: req.displayName,
      status: req.status,
      authMode: req.authMode,
      lastSuccessfulSyncAt: lastSuccess,
      lastAttemptedSyncAt: mpLogs[0]?.createdAt ?? null,
      latestObservationAt: latestObs,
      freshnessSlaHours: sla,
      isFresh: isFreshWithinHours(lastSuccess ?? latestObs, sla),
      reliabilityScore: req.status === "csv_only" || req.status === "connected" ? 100 : 0,
      consecutiveFailures: 0,
      importedProductsCount: mpProducts.length,
      rejectedRecordsCount: store.rejectedCounts[req.marketplace] ?? 0,
      verifiedPriceCount: mpProducts.filter((p) => p.currentPrice !== null).length,
      quotaNote: QUOTA_NOTES[req.marketplace],
      missingRequirements: req.missingRequirements,
      lastErrorMessage: mpLogs.find((l) => l.level === "error")?.message ?? null,
      recentLogs: mpLogs.map((l) => ({
        id: l.id,
        level: l.level,
        message: l.message,
        createdAt: l.createdAt,
      })),
    };
  });

  return {
    mode: "local_live",
    generatedAtMs: Date.now(),
    supabaseConfigured: supabaseReady,
    demoSandboxAllowed: demoAllowed,
    products: store.liveProducts.map((p) => ({
      ...p,
      isArchived: p.isArchived || store.archivedProductIds.has(p.id),
    })),
    promotions: store.livePromotions,
    performance: store.livePerformance,
    marketplaceHealth: health,
    trendSignals: store.liveTrendSignals,
    trendsLastSyncedAt: store.trendsLastSyncedAt,
    trendsStatusMessage: store.trendsStatusMessage,
    recentJobs: store.jobs,
    scoringWeights: store.scoringWeights,
  };
}

export async function ingestNormalizedProducts(params: {
  marketplace: MarketplaceSlug;
  incoming: NormalizedCatalogProduct[];
  triggeredBy: "cron" | "manual" | "csv_upload";
  jobType: SyncJobRecord["jobType"];
  rejectedCount?: number;
}): Promise<IngestionBatchSummary & { job: SyncJobRecord }> {
  const store = getMemoryStore();
  store.demoModeSelected = false;
  const nowIso = new Date().toISOString();
  const rejected = params.rejectedCount ?? 0;
  if (rejected > 0) {
    recordRejectedRows(params.marketplace, rejected);
  }

  const summary = runDiscoveryIngestionBatch({
    incoming: params.incoming,
    existingLiveProducts: store.liveProducts,
    performanceRecords: store.livePerformance,
    weights: store.scoringWeights,
  });

  for (const product of summary.upsertedProducts) {
    const idx = store.liveProducts.findIndex((p) => p.id === product.id);
    if (idx >= 0) {
      store.liveProducts[idx] = product;
    } else {
      store.liveProducts.unshift(product);
    }
  }

  const job: SyncJobRecord = {
    id: `job-${Date.now()}`,
    jobType: params.jobType,
    marketplace: params.marketplace,
    triggeredBy: params.triggeredBy,
    status: "succeeded",
    itemsProcessed: summary.processed,
    itemsCreated: summary.inserted,
    itemsUpdated: summary.updated,
    itemsSkippedDuplicate: summary.skippedDuplicate,
    itemsRejected: rejected,
    errorSummary: null,
    startedAt: nowIso,
    completedAt: new Date().toISOString(),
  };

  store.jobs.unshift(job);
  store.logs.unshift({
    id: `log-${Date.now()}`,
    marketplace: params.marketplace,
    level: "info",
    message: `${params.jobType}: processed ${summary.processed}, created ${summary.inserted}, updated ${summary.updated}, skipped ${summary.skippedDuplicate}, rejected ${rejected}.`,
    createdAt: nowIso,
  });

  const admin = createServiceRoleClient();
  if (admin) {
    const [{ data: mpRow }, { data: chRows }] = await Promise.all([
      admin.from("marketplaces").select("id").eq("slug", params.marketplace).single(),
      admin.from("channels").select("id, slug"),
    ]);

    const channelMap = new Map<string, string>(
      (chRows ?? []).map((c) => [String(c.slug), String(c.id)]),
    );

    if (mpRow?.id) {
      for (const product of summary.upsertedProducts) {
        const channelId = product.channel ? channelMap.get(product.channel) ?? null : null;
        const { data: upserted } = await admin
          .from("products")
          .upsert(
            {
              marketplace_id: mpRow.id,
              external_product_id: product.externalProductId,
              canonical_url: product.canonicalUrl,
              product_url: product.productUrl,
              name: product.name,
              raw_category: product.category,
              raw_subcategory: product.subcategory,
              channel_id: channelId,
              needs_channel_review: product.needsChannelReview,
              image_url: product.imageUrl,
              current_price: product.currentPrice,
              previous_price: product.previousPrice,
              mrp: product.mrp,
              discount_percentage: product.discountPercentage,
              rating: product.rating,
              review_count: product.reviewCount,
              availability: product.availability,
              verified_order_count: product.verifiedOrderCount,
              verified_order_evidence: product.verifiedOrderEvidence,
              verified_commission_rate: product.affiliateCommissionRate,
              source_attribution: product.sourceAttribution,
              is_demo: false,
              is_stale: false,
              last_updated_at: product.lastUpdatedAt,
            },
            { onConflict: "marketplace_id,external_product_id,is_demo" },
          )
          .select("id")
          .single();

        if (upserted?.id) {
          await admin.from("product_scores").upsert(
            {
              product_id: upserted.id,
              overall_score: product.score.overallScore,
              ranking_band: product.score.rankingBand,
              data_confidence: product.score.dataConfidence,
              trend_direction: product.score.trendDirection,
              score_delta: product.score.scoreDelta,
              factor_breakdown: product.score.factorBreakdown,
              verified_facts: product.score.verifiedFacts,
              estimated_indicators: product.score.estimatedIndicators,
              unavailable_metrics: product.score.unavailableMetrics,
              positive_signals: product.score.positiveSignals,
              negative_signals: product.score.negativeSignals,
              explanation: product.score.explanation,
              calibration_multiplier: product.score.calibrationMultiplier,
              calculated_at: nowIso,
            },
            { onConflict: "product_id" },
          );

          if (product.currentPrice !== null) {
            await admin.from("product_prices").insert({
              product_id: upserted.id,
              price: product.currentPrice,
              previous_price: product.previousPrice,
              mrp: product.mrp,
              discount_percentage: product.discountPercentage,
              availability: product.availability,
              source_attribution: product.sourceAttribution,
              recorded_at: nowIso,
            });
          }

          if (product.affiliateLink) {
            await admin.from("affiliate_links").upsert(
              {
                product_id: upserted.id,
                marketplace_id: mpRow.id,
                affiliate_url: product.affiliateLink,
                commission_rate: product.affiliateCommissionRate,
                commission_verified: product.commissionVerified,
              },
              { onConflict: "product_id,affiliate_url" },
            );
          }
        }
      }

      await admin.from("discovery_jobs").insert({
        job_type: params.jobType,
        marketplace_id: mpRow.id,
        triggered_by: params.triggeredBy,
        status: "succeeded",
        items_processed: summary.processed,
        items_created: summary.inserted,
        items_updated: summary.updated,
        items_skipped_duplicate: summary.skippedDuplicate,
        items_rejected: rejected,
        started_at: job.startedAt,
        completed_at: job.completedAt,
      });
    }
  }

  return { ...summary, job };
}

export async function toggleDemoSandboxMode(enabled: boolean): Promise<boolean> {
  const store = getMemoryStore();
  store.demoModeSelected = enabled && isDemoSandboxAllowed();
  return store.demoModeSelected;
}

export async function recalculateWorkspaceTrends(): Promise<{
  recalculated: number;
  staleMarked: number;
}> {
  const store = getMemoryStore();
  const staleSet = new Set(detectStaleProducts(store.liveProducts, 24).map((p) => p.id));

  store.liveProducts = store.liveProducts.map((product) => {
    const calibration = computeCalibrationMultiplier(store.livePerformance, {
      marketplace: product.marketplace,
      channel: product.channel,
      category: product.category,
    });
    const updatedScore = scoreProduct({
      name: product.name,
      category: product.category,
      subcategory: product.subcategory,
      channel: product.channel,
      currentPrice: product.currentPrice,
      previousPrice: product.previousPrice,
      mrp: product.mrp,
      discountPercentage: product.discountPercentage,
      rating: product.rating,
      reviewCount: product.reviewCount,
      availability: product.availability,
      verifiedOrderCount: product.verifiedOrderCount,
      verifiedOrderEvidence: product.verifiedOrderEvidence,
      affiliateCommissionRate: product.affiliateCommissionRate,
      commissionVerified: product.commissionVerified,
      imageUrl: product.imageUrl,
      priceHistory: product.priceHistory,
      trendHistory: product.trendHistory,
      calibrationMultiplier: calibration.multiplier,
      weights: store.scoringWeights,
    });

    return {
      ...product,
      isStale: staleSet.has(product.id),
      score: updatedScore,
    };
  });

  // Also refresh staleness in Supabase when configured
  const admin = createServiceRoleClient();
  if (admin) {
    const cutoffIso = new Date(Date.now() - 24 * 3_600_000).toISOString();
    await admin
      .from("products")
      .update({ is_stale: true })
      .eq("is_demo", false)
      .lt("last_updated_at", cutoffIso);
  }

  return {
    recalculated: store.liveProducts.length,
    staleMarked: staleSet.size,
  };
}

export async function addOrUpdatePromotionItem(params: {
  productId: string;
  status?: PromotionStatus;
  includeDemo?: boolean;
}): Promise<PromotionQueueItem | null> {
  const snapshot = await getWorkspaceSnapshot({ includeDemo: params.includeDemo });
  const product = snapshot.products.find((p) => p.id === params.productId);
  if (!product) return null;

  const store = getMemoryStore();
  const targetList = product.isDemo ? store.demoPromotions : store.livePromotions;
  const existingIdx = targetList.findIndex((item) => item.productId === product.id);
  const channel = product.channel ?? "daily_blendd";

  if (existingIdx >= 0) {
    const current = targetList[existingIdx]!;
    const updated: PromotionQueueItem = {
      ...current,
      status: params.status ?? current.status,
      publishedAt:
        params.status === "Published" && !current.publishedAt
          ? new Date().toISOString()
          : current.publishedAt,
      updatedAt: new Date().toISOString(),
    };
    targetList[existingIdx] = updated;

    if (!product.isDemo && isSupabaseConfigured()) {
      const supabase = await createServerSupabaseClient();
      const { data: userData } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
      if (supabase && userData.user) {
        await supabase
          .from("promotion_queue")
          .update({
            status: updated.status,
            published_at: updated.publishedAt,
          })
          .eq("product_id", product.id)
          .eq("user_id", userData.user.id);
      }
    }

    return updated;
  }

  const draft = generateVideoConceptDraft({
    name: product.name,
    category: product.category,
    channel,
    marketplace: product.marketplace,
    currentPrice: product.currentPrice,
    discountPercentage: product.discountPercentage,
    rating: product.rating,
  });

  const created: PromotionQueueItem = {
    id: `promo-${Date.now()}`,
    productId: product.id,
    productName: product.name,
    marketplace: product.marketplace,
    channel,
    status: params.status ?? "Shortlisted",
    videoConcept: draft.videoConcept,
    videoHook: draft.videoHook,
    videoStructure: draft.videoStructure,
    productBenefits: draft.productBenefits,
    captionDraft: draft.captionDraft,
    hashtags: draft.hashtags,
    callToAction: draft.callToAction,
    affiliateLink: product.affiliateLink,
    needsPhysicalDemo: draft.needsPhysicalDemo,
    complianceVerified: true,
    complianceNotes: draft.complianceNotes,
    scheduledPublishAt: null,
    publishedAt: params.status === "Published" ? new Date().toISOString() : null,
    views: 0,
    linkClicks: 0,
    conversions: 0,
    revenueInr: 0,
    isDemo: product.isDemo,
    updatedAt: new Date().toISOString(),
  };

  if (!product.isDemo && isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data: userData } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
    if (supabase && userData.user) {
      const { data: channelRow } = await supabase
        .from("channels")
        .select("id")
        .eq("slug", channel)
        .single();
      if (channelRow?.id) {
        const { data: inserted } = await supabase
          .from("promotion_queue")
          .upsert(
            {
              user_id: userData.user.id,
              product_id: product.id,
              channel_id: channelRow.id,
              status: created.status,
              video_concept: created.videoConcept,
              video_hook: created.videoHook,
              video_structure: created.videoStructure,
              product_benefits: created.productBenefits,
              caption_draft: created.captionDraft,
              hashtags: created.hashtags,
              call_to_action: created.callToAction,
              affiliate_link: created.affiliateLink,
              needs_physical_demo: created.needsPhysicalDemo,
              compliance_verified: true,
              compliance_notes: created.complianceNotes,
              published_at: created.publishedAt,
              is_demo: false,
            },
            { onConflict: "user_id,product_id" },
          )
          .select("id")
          .single();
        if (inserted?.id) created.id = String(inserted.id);
      }
    }
  }

  targetList.unshift(created);
  return created;
}

export async function archiveProductById(productId: string): Promise<boolean> {
  const store = getMemoryStore();
  store.archivedProductIds.add(productId);
  const live = store.liveProducts.find((p) => p.id === productId);
  if (live) live.isArchived = true;

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      await supabase.from("products").update({ is_archived: true }).eq("id", productId);
    }
  }
  return true;
}

export async function updatePromotionStatus(
  promotionId: string,
  status: PromotionStatus,
): Promise<PromotionQueueItem | null> {
  const store = getMemoryStore();

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data: userData } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
    if (supabase && userData.user) {
      const publishedAt = status === "Published" ? new Date().toISOString() : undefined;
      const { data: updatedRow } = await supabase
        .from("promotion_queue")
        .update({
          status,
          ...(publishedAt ? { published_at: publishedAt } : {}),
        })
        .eq("id", promotionId)
        .eq("user_id", userData.user.id)
        .select("id")
        .single();

      if (updatedRow) {
        const snapshot = await getWorkspaceSnapshot();
        const found = snapshot.promotions.find((p) => p.id === promotionId);
        if (found) return found;
      }
    }
  }

  for (const list of [store.livePromotions, store.demoPromotions]) {
    const idx = list.findIndex((item) => item.id === promotionId);
    if (idx >= 0) {
      const current = list[idx]!;
      const updated: PromotionQueueItem = {
        ...current,
        status,
        publishedAt:
          status === "Published" && !current.publishedAt
            ? new Date().toISOString()
            : current.publishedAt,
        updatedAt: new Date().toISOString(),
      };
      list[idx] = updated;
      return updated;
    }
  }
  return null;
}

export async function syncFlipkartLiveFeed(category?: string): Promise<{
  ok: boolean;
  message: string;
  inserted: number;
}> {
  const adapter = getMarketplaceAdapter("flipkart");
  const result = await adapter.fetchCatalog({ category, limit: 25 });
  if (!result.ok) {
    const store = getMemoryStore();
    store.logs.unshift({
      id: `log-fk-${Date.now()}`,
      marketplace: "flipkart",
      level: result.status === "unconfigured" ? "warn" : "error",
      message: result.message,
      createdAt: new Date().toISOString(),
    });
    return { ok: false, message: result.message, inserted: 0 };
  }

  const batch = await ingestNormalizedProducts({
    marketplace: "flipkart",
    incoming: result.products,
    triggeredBy: "cron",
    jobType: "feed_refresh",
  });
  return { ok: true, message: result.message, inserted: batch.inserted };
}

export async function syncEbayLiveFeed(category?: string): Promise<{
  ok: boolean;
  message: string;
  inserted: number;
}> {
  const adapter = getMarketplaceAdapter("ebay");
  const result = await adapter.fetchCatalog({ category, limit: 20 });
  if (!result.ok) {
    const store = getMemoryStore();
    store.logs.unshift({
      id: `log-eb-${Date.now()}`,
      marketplace: "ebay",
      level: result.status === "unconfigured" ? "warn" : "error",
      message: result.message,
      createdAt: new Date().toISOString(),
    });
    return { ok: false, message: result.message, inserted: 0 };
  }

  const batch = await ingestNormalizedProducts({
    marketplace: "ebay",
    incoming: result.products,
    triggeredBy: "cron",
    jobType: "feed_refresh",
  });
  return { ok: true, message: result.message, inserted: batch.inserted };
}

export async function syncGoogleTrendsIndia(): Promise<GoogleTrendsFetchResult> {
  const result = await fetchGoogleTrendsIndiaRss("IN");
  const store = getMemoryStore();
  store.trendsLastSyncedAt = result.fetchedAt;
  store.trendsStatusMessage = result.message;

  if (result.ok && result.signals.length > 0) {
    // Merge deduplicated by normalized keyword
    const map = new Map<string, TrendSignalRecord>();
    for (const sig of [...result.signals, ...store.liveTrendSignals]) {
      const key = `${sig.geo}:${sig.keyword.toLowerCase()}`;
      if (!map.has(key)) map.set(key, sig);
    }
    store.liveTrendSignals = Array.from(map.values()).slice(0, 50);

    const admin = createServiceRoleClient();
    if (admin) {
      for (const sig of result.signals) {
        const observedHour = sig.observedAt.slice(0, 13);
        await admin.from("trend_signals").upsert(
          {
            geo: sig.geo,
            keyword: sig.keyword,
            keyword_normalized: sig.keyword.toLowerCase(),
            observed_hour: observedHour,
            approx_traffic_label: sig.approxTrafficLabel,
            approx_traffic_value: sig.approxTrafficValue,
            matched_channel: sig.matchedChannel,
            matched_category: sig.matchedCategory,
            news_headline: sig.newsHeadline,
            news_url: sig.newsUrl,
            source_attribution: sig.sourceAttribution,
            observed_at: sig.observedAt,
            is_demo: false,
          },
          { onConflict: "geo,keyword_normalized,observed_hour,is_demo" },
        );
      }
    }
  }

  return result;
}
