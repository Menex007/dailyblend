import { z } from "zod";

export const ChannelSlugSchema = z.enum(["tara_trends", "daily_blendd"]);
export type ChannelSlug = z.infer<typeof ChannelSlugSchema>;

export const MarketplaceSlugSchema = z.enum(["flipkart", "meesho", "myntra", "ebay"]);
export type MarketplaceSlug = z.infer<typeof MarketplaceSlugSchema>;

export const AvailabilitySchema = z.enum(["in_stock", "low_stock", "out_of_stock", "unknown"]);
export type Availability = z.infer<typeof AvailabilitySchema>;

export const TrendDirectionSchema = z.enum(["rising", "steady", "falling", "insufficient_data"]);
export type TrendDirection = z.infer<typeof TrendDirectionSchema>;

export const RankingBandSchema = z.enum(["Priority A", "Priority B", "Watchlist", "Excluded"]);
export type RankingBand = z.infer<typeof RankingBandSchema>;

export const PromotionStatusSchema = z.enum([
  "Discovered",
  "Shortlisted",
  "Researching",
  "Ready to Create",
  "Video Created",
  "Published",
  "Performing",
  "Archived",
]);
export type PromotionStatus = z.infer<typeof PromotionStatusSchema>;

export const ConnectionStatusSchema = z.enum(["connected", "csv_only", "degraded", "unconfigured", "error"]);
export type ConnectionStatus = z.infer<typeof ConnectionStatusSchema>;

export interface ScoreFactorDetail {
  key: keyof ScoringWeights;
  label: string;
  maxPoints: number;
  awardedPoints: number | null;
  isAvailable: boolean;
  kind: "verified_fact" | "estimated_indicator";
  rationale: string;
}

export interface ScoringWeights {
  verified_sales_evidence: number;
  recent_popularity: number;
  trend_acceleration: number;
  price_attractiveness: number;
  ratings_and_reviews: number;
  short_video_potential: number;
  affiliate_commission_potential: number;
  availability_and_stability: number;
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  verified_sales_evidence: 25,
  recent_popularity: 20,
  trend_acceleration: 15,
  price_attractiveness: 10,
  ratings_and_reviews: 10,
  short_video_potential: 10,
  affiliate_commission_potential: 5,
  availability_and_stability: 5,
};

export interface ProductScoreResult {
  overallScore: number;
  rankingBand: RankingBand;
  dataConfidence: number;
  trendDirection: TrendDirection;
  scoreDelta: number;
  factorBreakdown: ScoreFactorDetail[];
  verifiedFacts: string[];
  estimatedIndicators: string[];
  unavailableMetrics: string[];
  positiveSignals: string[];
  negativeSignals: string[];
  explanation: string;
  calibrationMultiplier: number;
}

export interface PricePoint {
  recordedAt: string;
  price: number;
  mrp: number | null;
  discountPercentage: number | null;
  availability: Availability;
}

export interface TrendPoint {
  recordedAt: string;
  overallScore: number;
  popularityIndex: number | null;
  trendVelocity: number;
}

export interface ProductVariant {
  id: string;
  title: string;
  price: number | null;
  availability: Availability;
  attributes: Record<string, string>;
}

export interface ProductRecord {
  id: string;
  externalProductId: string;
  marketplace: MarketplaceSlug;
  channel: ChannelSlug | null;
  needsChannelReview: boolean;
  name: string;
  category: string;
  subcategory: string | null;
  imageUrl: string | null;
  productUrl: string;
  canonicalUrl: string;
  currentPrice: number | null;
  previousPrice: number | null;
  mrp: number | null;
  discountPercentage: number | null;
  rating: number | null;
  reviewCount: number | null;
  availability: Availability;
  variants: ProductVariant[];
  firstDiscoveredAt: string;
  lastUpdatedAt: string;
  priceHistory: PricePoint[];
  trendHistory: TrendPoint[];
  affiliateLink: string | null;
  affiliateCommissionRate: number | null;
  commissionVerified: boolean;
  verifiedOrderCount: number | null;
  verifiedOrderEvidence: string | null;
  sourceAttribution: string;
  isDemo: boolean;
  isArchived: boolean;
  isStale: boolean;
  score: ProductScoreResult;
}

export interface MarketplaceHealth {
  marketplace: MarketplaceSlug;
  displayName: string;
  status: ConnectionStatus;
  authMode: "api_key" | "csv_manual" | "affiliate_tag";
  lastSuccessfulSyncAt: string | null;
  lastAttemptedSyncAt: string | null;
  latestObservationAt: string | null;
  freshnessSlaHours: number;
  isFresh: boolean;
  reliabilityScore: number;
  consecutiveFailures: number;
  importedProductsCount: number;
  rejectedRecordsCount: number;
  verifiedPriceCount: number;
  quotaNote: string;
  missingRequirements: string[];
  lastErrorMessage: string | null;
  recentLogs: Array<{
    id: string;
    level: "info" | "warn" | "error";
    message: string;
    createdAt: string;
  }>;
}

export interface TrendSignalRecord {
  id: string;
  geo: string;
  keyword: string;
  approxTrafficLabel: string;
  approxTrafficValue: number;
  matchedChannel: ChannelSlug | null;
  matchedCategory: string | null;
  newsHeadline: string | null;
  newsUrl: string | null;
  sourceAttribution: string;
  observedAt: string;
  isDemo: boolean;
}

export interface PromotionQueueItem {
  id: string;
  productId: string;
  productName: string;
  marketplace: MarketplaceSlug;
  channel: ChannelSlug;
  status: PromotionStatus;
  videoConcept: string;
  videoHook: string;
  videoStructure: string[];
  productBenefits: string[];
  captionDraft: string;
  hashtags: string[];
  callToAction: string;
  affiliateLink: string | null;
  needsPhysicalDemo: boolean;
  complianceVerified: boolean;
  complianceNotes: string;
  scheduledPublishAt: string | null;
  publishedAt: string | null;
  views: number;
  linkClicks: number;
  conversions: number;
  revenueInr: number;
  isDemo: boolean;
  updatedAt: string;
}

export interface AffiliatePerformanceRecord {
  id: string;
  marketplace: MarketplaceSlug;
  channel: ChannelSlug;
  category: string;
  periodStart: string;
  periodEnd: string;
  clicks: number;
  orders: number;
  cancellations: number;
  grossCommissionInr: number;
  netEarningsInr: number;
  isDemo: boolean;
}
