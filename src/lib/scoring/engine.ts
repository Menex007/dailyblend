import {
  DEFAULT_SCORING_WEIGHTS,
  type Availability,
  type ChannelSlug,
  type PricePoint,
  type ProductScoreResult,
  type RankingBand,
  type ScoreFactorDetail,
  type ScoringWeights,
  type TrendDirection,
  type TrendPoint,
} from "@/lib/types/domain";

export type SourceReliabilityTier =
  | "official_api"
  | "authorised_csv"
  | "manual_entry"
  | "search_signal_only";

export interface ScoringInput {
  name: string;
  category: string;
  subcategory?: string | null;
  channel: ChannelSlug | null;
  currentPrice: number | null;
  previousPrice: number | null;
  mrp: number | null;
  discountPercentage: number | null;
  rating: number | null;
  reviewCount: number | null;
  availability: Availability;
  verifiedOrderCount: number | null;
  verifiedOrderEvidence: string | null;
  affiliateCommissionRate: number | null;
  commissionVerified: boolean;
  imageUrl: string | null;
  priceHistory: PricePoint[];
  trendHistory: TrendPoint[];
  calibrationMultiplier?: number;
  sourceReliabilityTier?: SourceReliabilityTier;
  weights?: ScoringWeights;
}

const HIGH_VIDEO_SIGNAL_TERMS = [
  "organizer",
  "chopper",
  "dispenser",
  "scrubber",
  "mop",
  "lint",
  "sealer",
  "steamer",
  "frother",
  "sensor",
  "lamp",
  "foldable",
  "portable",
  "co-ord",
  "anarkali",
  "kurti",
  "saree",
  "jhumka",
  "serum",
  "heels",
  "tote",
  "sneakers",
  "kettle",
  "air fryer",
];

export function determineRankingBand(score: number): RankingBand {
  if (score >= 85) return "Priority A";
  if (score >= 70) return "Priority B";
  if (score >= 55) return "Watchlist";
  return "Excluded";
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

export function scoreProduct(input: ScoringInput): ProductScoreResult {
  const weights = input.weights ?? DEFAULT_SCORING_WEIGHTS;
  const calibrationMultiplier = input.calibrationMultiplier ?? 1.0;

  const verifiedFacts: string[] = [];
  const estimatedIndicators: string[] = [];
  const unavailableMetrics: string[] = [];
  const positiveSignals: string[] = [];
  const negativeSignals: string[] = [];
  const factorBreakdown: ScoreFactorDetail[] = [];

  let totalPossibleAvailableWeight = 0;
  let totalRawAwarded = 0;

  // 1. Verified sales evidence (25 pts) — strictly verified orders only
  if (input.verifiedOrderCount !== null && input.verifiedOrderCount >= 0) {
    const ratio = Math.min(1, Math.log10(input.verifiedOrderCount + 1) / Math.log10(1500));
    const pts = roundTwo(weights.verified_sales_evidence * ratio);
    totalPossibleAvailableWeight += weights.verified_sales_evidence;
    totalRawAwarded += pts;
    verifiedFacts.push(`Verified order evidence: ${input.verifiedOrderCount} orders`);
    if (input.verifiedOrderCount >= 100) {
      positiveSignals.push(`Verified demand (${input.verifiedOrderCount.toLocaleString("en-IN")} orders)`);
    } else if (input.verifiedOrderCount < 10) {
      negativeSignals.push(`Low verified order volume (${input.verifiedOrderCount})`);
    }
    factorBreakdown.push({
      key: "verified_sales_evidence",
      label: "Verified Sales Evidence",
      maxPoints: weights.verified_sales_evidence,
      awardedPoints: pts,
      isAvailable: true,
      kind: "verified_fact",
      rationale: input.verifiedOrderEvidence
        ? `${input.verifiedOrderCount} verified orders (${input.verifiedOrderEvidence}).`
        : `${input.verifiedOrderCount} verified orders recorded.`,
    });
  } else {
    unavailableMetrics.push("Verified sales/order evidence");
    negativeSignals.push("Verified sales evidence unavailable");
    factorBreakdown.push({
      key: "verified_sales_evidence",
      label: "Verified Sales Evidence",
      maxPoints: weights.verified_sales_evidence,
      awardedPoints: null,
      isAvailable: false,
      kind: "verified_fact",
      rationale: "Unavailable — no verified order count or sales report attached.",
    });
  }

  // 2. Recent popularity (20 pts) — derived from observed popularity index or review volume
  const latestTrend = input.trendHistory[input.trendHistory.length - 1];
  if (latestTrend?.popularityIndex !== null && latestTrend?.popularityIndex !== undefined) {
    const ratio = Math.min(1, Math.max(0, latestTrend.popularityIndex / 100));
    const pts = roundTwo(weights.recent_popularity * ratio);
    totalPossibleAvailableWeight += weights.recent_popularity;
    totalRawAwarded += pts;
    estimatedIndicators.push(`Popularity index: ${latestTrend.popularityIndex}/100`);
    if (latestTrend.popularityIndex >= 75) {
      positiveSignals.push(`Strong recent popularity index (${latestTrend.popularityIndex}/100)`);
    }
    factorBreakdown.push({
      key: "recent_popularity",
      label: "Recent Popularity",
      maxPoints: weights.recent_popularity,
      awardedPoints: pts,
      isAvailable: true,
      kind: "estimated_indicator",
      rationale: `Measured popularity index of ${latestTrend.popularityIndex}/100 from tracked snapshots.`,
    });
  } else if (input.reviewCount !== null && input.reviewCount > 0) {
    const ratio = Math.min(1, Math.log10(input.reviewCount + 1) / Math.log10(5000));
    const pts = roundTwo(weights.recent_popularity * ratio);
    totalPossibleAvailableWeight += weights.recent_popularity;
    totalRawAwarded += pts;
    estimatedIndicators.push(`Popularity proxy from ${input.reviewCount} verified reviews`);
    if (input.reviewCount >= 500) {
      positiveSignals.push(`High engagement (${input.reviewCount.toLocaleString("en-IN")} reviews)`);
    }
    factorBreakdown.push({
      key: "recent_popularity",
      label: "Recent Popularity",
      maxPoints: weights.recent_popularity,
      awardedPoints: pts,
      isAvailable: true,
      kind: "estimated_indicator",
      rationale: `Derived conservatively from ${input.reviewCount.toLocaleString("en-IN")} observed reviews (no external popularity feed).`,
    });
  } else {
    unavailableMetrics.push("Recent popularity signals");
    factorBreakdown.push({
      key: "recent_popularity",
      label: "Recent Popularity",
      maxPoints: weights.recent_popularity,
      awardedPoints: null,
      isAvailable: false,
      kind: "estimated_indicator",
      rationale: "Unavailable — neither popularity index nor review volume exists yet.",
    });
  }

  // 3. Trend acceleration (15 pts) & direction
  let trendDirection: TrendDirection = "insufficient_data";
  let scoreDelta = 0;
  if (input.trendHistory.length >= 2) {
    const first = input.trendHistory[0]!;
    const last = input.trendHistory[input.trendHistory.length - 1]!;
    scoreDelta = roundTwo(last.overallScore - first.overallScore);
    const velocity = last.trendVelocity;

    if (velocity >= 3 || scoreDelta >= 4) {
      trendDirection = "rising";
      positiveSignals.push(`Rising momentum (+${Math.max(velocity, scoreDelta).toFixed(1)} trend velocity)`);
    } else if (velocity <= -3 || scoreDelta <= -4) {
      trendDirection = "falling";
      negativeSignals.push(`Cooling momentum (${Math.min(velocity, scoreDelta).toFixed(1)} velocity)`);
    } else {
      trendDirection = "steady";
    }

    const normalized = Math.min(1, Math.max(0, (velocity + 10) / 25));
    const pts = roundTwo(weights.trend_acceleration * normalized);
    totalPossibleAvailableWeight += weights.trend_acceleration;
    totalRawAwarded += pts;
    estimatedIndicators.push(`Trend velocity: ${velocity >= 0 ? "+" : ""}${velocity.toFixed(1)}`);

    factorBreakdown.push({
      key: "trend_acceleration",
      label: "Trend Acceleration",
      maxPoints: weights.trend_acceleration,
      awardedPoints: pts,
      isAvailable: true,
      kind: "estimated_indicator",
      rationale: `Computed across ${input.trendHistory.length} snapshots (velocity ${velocity.toFixed(1)}, score delta ${scoreDelta >= 0 ? "+" : ""}${scoreDelta.toFixed(1)}).`,
    });
  } else {
    unavailableMetrics.push("Multi-snapshot trend acceleration");
    factorBreakdown.push({
      key: "trend_acceleration",
      label: "Trend Acceleration",
      maxPoints: weights.trend_acceleration,
      awardedPoints: null,
      isAvailable: false,
      kind: "estimated_indicator",
      rationale: "Insufficient data — needs at least 2 historical snapshots to compute velocity.",
    });
  }

  // 4. Price attractiveness (10 pts)
  if (input.currentPrice !== null) {
    let priceRatio = 0.4;
    const discountPct =
      input.discountPercentage ??
      (input.mrp && input.mrp > input.currentPrice
        ? ((input.mrp - input.currentPrice) / input.mrp) * 100
        : 0);

    if (discountPct >= 40) priceRatio += 0.35;
    else if (discountPct >= 20) priceRatio += 0.22;
    else if (discountPct >= 10) priceRatio += 0.1;

    // Impulse-friendly Indian affiliate video sweet spot (₹199 - ₹1,999)
    if (input.currentPrice >= 199 && input.currentPrice <= 1999) {
      priceRatio += 0.25;
      positiveSignals.push(`Impulse-friendly price point (₹${Math.round(input.currentPrice)})`);
    } else if (input.currentPrice > 5000) {
      priceRatio -= 0.1;
      negativeSignals.push("High ticket price may reduce impulse video conversions");
    }

    if (input.previousPrice && input.currentPrice < input.previousPrice) {
      priceRatio += 0.15;
      const dropPct = Math.round(((input.previousPrice - input.currentPrice) / input.previousPrice) * 100);
      positiveSignals.push(`Recent price drop (-${dropPct}% vs previous ₹${Math.round(input.previousPrice)})`);
    }

    const clampedRatio = Math.min(1, Math.max(0, priceRatio));
    const pts = roundTwo(weights.price_attractiveness * clampedRatio);
    totalPossibleAvailableWeight += weights.price_attractiveness;
    totalRawAwarded += pts;
    verifiedFacts.push(`Current price ₹${Math.round(input.currentPrice)}${discountPct > 0 ? ` (${Math.round(discountPct)}% off)` : ""}`);

    factorBreakdown.push({
      key: "price_attractiveness",
      label: "Price Attractiveness",
      maxPoints: weights.price_attractiveness,
      awardedPoints: pts,
      isAvailable: true,
      kind: "verified_fact",
      rationale: `Price ₹${Math.round(input.currentPrice)}${discountPct > 0 ? ` with ${Math.round(discountPct)}% discount` : ""}.`,
    });
  } else {
    unavailableMetrics.push("Product pricing");
    negativeSignals.push("Current price missing");
    factorBreakdown.push({
      key: "price_attractiveness",
      label: "Price Attractiveness",
      maxPoints: weights.price_attractiveness,
      awardedPoints: null,
      isAvailable: false,
      kind: "verified_fact",
      rationale: "Unavailable — no price recorded in source data.",
    });
  }

  // 5. Ratings & reviews (10 pts)
  if (input.rating !== null) {
    const ratingNormalized = Math.max(0, Math.min(1, (input.rating - 2.5) / 2.2));
    const volumeBoost =
      input.reviewCount !== null && input.reviewCount > 0
        ? Math.min(1, Math.log10(input.reviewCount + 1) / Math.log10(1000))
        : 0.35;
    const ratio = ratingNormalized * 0.7 + volumeBoost * 0.3;
    const pts = roundTwo(weights.ratings_and_reviews * ratio);
    totalPossibleAvailableWeight += weights.ratings_and_reviews;
    totalRawAwarded += pts;
    verifiedFacts.push(`Rating ${input.rating.toFixed(1)}★ (${input.reviewCount ?? "unknown"} reviews)`);

    if (input.rating >= 4.2 && (input.reviewCount ?? 0) >= 100) {
      positiveSignals.push(`Strong quality proof (${input.rating.toFixed(1)}★ across ${input.reviewCount} reviews)`);
    } else if (input.rating < 3.7) {
      negativeSignals.push(`Below-threshold rating (${input.rating.toFixed(1)}★) — high return risk`);
    }

    factorBreakdown.push({
      key: "ratings_and_reviews",
      label: "Ratings & Reviews",
      maxPoints: weights.ratings_and_reviews,
      awardedPoints: pts,
      isAvailable: true,
      kind: "verified_fact",
      rationale: `${input.rating.toFixed(1)}★ rating${input.reviewCount !== null ? ` from ${input.reviewCount} reviews` : " (review count missing)"}.`,
    });
  } else {
    unavailableMetrics.push("Customer rating");
    negativeSignals.push("Customer rating unavailable");
    factorBreakdown.push({
      key: "ratings_and_reviews",
      label: "Ratings & Reviews",
      maxPoints: weights.ratings_and_reviews,
      awardedPoints: null,
      isAvailable: false,
      kind: "verified_fact",
      rationale: "Unavailable — no verified rating in source feed.",
    });
  }

  // 6. Short-video potential (10 pts) — explicitly an estimated indicator
  const lowerCombined = `${input.name} ${input.category} ${input.subcategory ?? ""}`.toLowerCase();
  const matchedTerms = HIGH_VIDEO_SIGNAL_TERMS.filter((term) => lowerCombined.includes(term));
  let videoRatio = 0.35;
  if (matchedTerms.length >= 2) videoRatio += 0.4;
  else if (matchedTerms.length === 1) videoRatio += 0.25;
  if (input.imageUrl) videoRatio += 0.15;
  if (input.channel !== null) videoRatio += 0.1;

  const videoPts = roundTwo(weights.short_video_potential * Math.min(1, videoRatio));
  totalPossibleAvailableWeight += weights.short_video_potential;
  totalRawAwarded += videoPts;
  estimatedIndicators.push(
    `Estimated short-video visual potential (${matchedTerms.length > 0 ? matchedTerms.slice(0, 3).join(", ") : "general showcase"})`,
  );
  if (matchedTerms.length >= 1) {
    positiveSignals.push(`Visual demo / styling appeal (${matchedTerms.slice(0, 2).join(", ")})`);
  }

  factorBreakdown.push({
    key: "short_video_potential",
    label: "Short-Video Potential",
    maxPoints: weights.short_video_potential,
    awardedPoints: videoPts,
    isAvailable: true,
    kind: "estimated_indicator",
    rationale: `Estimated from product visual/demo attributes (${matchedTerms.length > 0 ? matchedTerms.join(", ") : "standard listing"}). Not a guarantee of virality.`,
  });

  // 7. Affiliate commission potential (5 pts) — only awarded if verified
  if (input.affiliateCommissionRate !== null && input.commissionVerified) {
    const commRatio = Math.min(1, input.affiliateCommissionRate / 12);
    const pts = roundTwo(weights.affiliate_commission_potential * commRatio);
    totalPossibleAvailableWeight += weights.affiliate_commission_potential;
    totalRawAwarded += pts;
    verifiedFacts.push(`Verified commission rate: ${input.affiliateCommissionRate}%`);
    if (input.affiliateCommissionRate >= 8) {
      positiveSignals.push(`Attractive ${input.affiliateCommissionRate}% affiliate commission`);
    }
    factorBreakdown.push({
      key: "affiliate_commission_potential",
      label: "Affiliate Commission",
      maxPoints: weights.affiliate_commission_potential,
      awardedPoints: pts,
      isAvailable: true,
      kind: "verified_fact",
      rationale: `Verified ${input.affiliateCommissionRate}% commission rate.`,
    });
  } else {
    unavailableMetrics.push("Verified affiliate commission rate");
    factorBreakdown.push({
      key: "affiliate_commission_potential",
      label: "Affiliate Commission",
      maxPoints: weights.affiliate_commission_potential,
      awardedPoints: null,
      isAvailable: false,
      kind: "verified_fact",
      rationale: "Unavailable — commission rate has not been verified from affiliate portal/report.",
    });
  }

  // 8. Availability & stability (5 pts)
  if (input.availability !== "unknown") {
    let availRatio = 0;
    if (input.availability === "in_stock") availRatio = 1;
    else if (input.availability === "low_stock") {
      availRatio = 0.5;
      negativeSignals.push("Low stock warning — verify availability before filming");
    } else {
      availRatio = 0;
      negativeSignals.push("Currently out of stock — do not promote");
    }
    const pts = roundTwo(weights.availability_and_stability * availRatio);
    totalPossibleAvailableWeight += weights.availability_and_stability;
    totalRawAwarded += pts;
    verifiedFacts.push(`Stock status: ${input.availability.replaceAll("_", " ")}`);
    factorBreakdown.push({
      key: "availability_and_stability",
      label: "Availability & Stability",
      maxPoints: weights.availability_and_stability,
      awardedPoints: pts,
      isAvailable: true,
      kind: "verified_fact",
      rationale: `Current stock status is ${input.availability.replaceAll("_", " ")}.`,
    });
  } else {
    unavailableMetrics.push("Stock availability");
    negativeSignals.push("Stock availability unverified");
    factorBreakdown.push({
      key: "availability_and_stability",
      label: "Availability & Stability",
      maxPoints: weights.availability_and_stability,
      awardedPoints: null,
      isAvailable: false,
      kind: "verified_fact",
      rationale: "Unavailable — stock status not supplied by source.",
    });
  }

  // Data confidence directly reflects fraction of total 100 points backed by available data,
  // adjusted conservatively by source reliability tier (search signals never impersonate sales).
  const totalConfiguredWeight = Object.values(weights).reduce((sum, val) => sum + val, 0) || 100;
  const rawCoverage = (totalPossibleAvailableWeight / totalConfiguredWeight) * 100;
  const tierFactor =
    input.sourceReliabilityTier === "search_signal_only"
      ? 0.55
      : input.sourceReliabilityTier === "manual_entry"
        ? 0.9
        : input.sourceReliabilityTier === "authorised_csv"
          ? 0.95
          : 1.0;
  const dataConfidence = Math.round(rawCoverage * tierFactor);

  // IMPORTANT: Do NOT inflate missing factors to 100%.
  // Score equals actual earned points across available factors, adjusted by calibration multiplier,
  // and capped to 0..100. Out-of-stock products are penalized so they never rank Priority A/B.
  let computedScore = totalRawAwarded * calibrationMultiplier;
  if (input.availability === "out_of_stock") {
    computedScore = Math.min(computedScore, 44);
  }

  const overallScore = Math.round(Math.max(0, Math.min(100, computedScore)) * 10) / 10;
  const rankingBand = determineRankingBand(overallScore);

  const explanation =
    unavailableMetrics.length === 0
      ? `Scored ${overallScore}/100 (${rankingBand}) with ${dataConfidence}% data confidence across all verified and estimated signals.`
      : `Scored ${overallScore}/100 (${rankingBand}) with ${dataConfidence}% confidence. Missing ${unavailableMetrics.length} signal(s) (${unavailableMetrics.join(", ")}) were marked unavailable rather than estimated.`;

  return {
    overallScore,
    rankingBand,
    dataConfidence,
    trendDirection,
    scoreDelta,
    factorBreakdown,
    verifiedFacts,
    estimatedIndicators,
    unavailableMetrics,
    positiveSignals,
    negativeSignals,
    explanation,
    calibrationMultiplier,
  };
}
