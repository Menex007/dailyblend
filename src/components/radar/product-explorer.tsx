"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Filter, PlusCircle, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  Availability,
  ChannelSlug,
  MarketplaceSlug,
  ProductRecord,
  TrendDirection,
} from "@/lib/types/domain";
import { formatInr, formatRelativeHours } from "@/lib/utils";
import {
  AvailabilityBadge,
  ChannelBadge,
  MarketplaceBadge,
  RankingBandBadge,
  TrendIndicator,
} from "./score-badges";

export type ProductSortKey =
  | "highest_potential"
  | "highest_verified_sales"
  | "fastest_rising"
  | "best_price_opportunity"
  | "most_recently_discovered";

interface ProductExplorerProps {
  products: ProductRecord[];
  title: string;
  subtitle?: string;
  fixedChannel?: ChannelSlug;
  defaultMinScore?: number;
  defaultSort?: ProductSortKey;
  maxRows?: number;
  onlyNeedsReview?: boolean;
}

export function ProductExplorer({
  products,
  title,
  subtitle,
  fixedChannel,
  defaultMinScore = 0,
  defaultSort = "highest_potential",
  maxRows,
  onlyNeedsReview = false,
}: ProductExplorerProps) {
  const router = useRouter();
  const [marketplace, setMarketplace] = useState<"all" | MarketplaceSlug>("all");
  const [category, setCategory] = useState<string>("all");
  const [minPrice, setMinPrice] = useState<string>("");
  const [maxPrice, setMaxPrice] = useState<string>("");
  const [minScore, setMinScore] = useState<number>(defaultMinScore);
  const [trendDirection, setTrendDirection] = useState<"all" | TrendDirection>("all");
  const [minRating, setMinRating] = useState<number>(0);
  const [availability, setAvailability] = useState<"all" | Availability>("all");
  const [minConfidence, setMinConfidence] = useState<number>(0);
  const [sortBy, setSortBy] = useState<ProductSortKey>(defaultSort);
  const [queuedId, setQueuedId] = useState<string | null>(null);

  const categories = useMemo(() => {
    const base = fixedChannel
      ? products.filter((p) => p.channel === fixedChannel)
      : products;
    return Array.from(new Set(base.map((p) => p.category))).sort();
  }, [products, fixedChannel]);

  const filtered = useMemo(() => {
    const minP = minPrice ? Number(minPrice) : null;
    const maxP = maxPrice ? Number(maxPrice) : null;

    const result = products.filter((p) => {
      if (p.isArchived) return false;
      if (fixedChannel && p.channel !== fixedChannel) return false;
      if (onlyNeedsReview && !p.needsChannelReview && p.score.dataConfidence >= 65) return false;
      if (marketplace !== "all" && p.marketplace !== marketplace) return false;
      if (category !== "all" && p.category !== category) return false;
      if (minP !== null && (p.currentPrice === null || p.currentPrice < minP)) return false;
      if (maxP !== null && (p.currentPrice === null || p.currentPrice > maxP)) return false;
      if (p.score.overallScore < minScore) return false;
      if (trendDirection !== "all" && p.score.trendDirection !== trendDirection) return false;
      if (minRating > 0 && (p.rating === null || p.rating < minRating)) return false;
      if (availability !== "all" && p.availability !== availability) return false;
      if (p.score.dataConfidence < minConfidence) return false;
      return true;
    });

    const sorted = [...result].sort((a, b) => {
      switch (sortBy) {
        case "highest_verified_sales":
          return (b.verifiedOrderCount ?? -1) - (a.verifiedOrderCount ?? -1);
        case "fastest_rising": {
          const aVel = a.trendHistory[a.trendHistory.length - 1]?.trendVelocity ?? -999;
          const bVel = b.trendHistory[b.trendHistory.length - 1]?.trendVelocity ?? -999;
          if (bVel !== aVel) return bVel - aVel;
          return b.score.scoreDelta - a.score.scoreDelta;
        }
        case "best_price_opportunity": {
          const aDrop =
            a.previousPrice && a.currentPrice ? (a.previousPrice - a.currentPrice) / a.previousPrice : 0;
          const bDrop =
            b.previousPrice && b.currentPrice ? (b.previousPrice - b.currentPrice) / b.previousPrice : 0;
          const aScore = (a.discountPercentage ?? 0) + aDrop * 100;
          const bScore = (b.discountPercentage ?? 0) + bDrop * 100;
          return bScore - aScore;
        }
        case "most_recently_discovered":
          return Date.parse(b.firstDiscoveredAt) - Date.parse(a.firstDiscoveredAt);
        case "highest_potential":
        default:
          return b.score.overallScore - a.score.overallScore;
      }
    });

    return maxRows ? sorted.slice(0, maxRows) : sorted;
  }, [
    products,
    fixedChannel,
    onlyNeedsReview,
    marketplace,
    category,
    minPrice,
    maxPrice,
    minScore,
    trendDirection,
    minRating,
    availability,
    minConfidence,
    sortBy,
    maxRows,
  ]);

  async function handleQuickQueue(product: ProductRecord) {
    setQueuedId(product.id);
    try {
      await fetch("/api/promotions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          status: "Shortlisted",
          includeDemo: product.isDemo,
        }),
      });
      router.refresh();
    } finally {
      setQueuedId(null);
    }
  }

  return (
    <Card className="gsap-reveal">
      <CardHeader className="border-b border-slate-100 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle className="text-base">{title}</CardTitle>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <Badge variant="default" className="w-fit tabular-nums">
            Showing {filtered.length} product{filtered.length === 1 ? "" : "s"}
          </Badge>
        </div>

        {/* Filter & Sort Controls */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          <select
            aria-label="Filter by marketplace"
            value={marketplace}
            onChange={(e) => setMarketplace(e.target.value as "all" | MarketplaceSlug)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="all">All Marketplaces</option>
            <option value="flipkart">Flipkart</option>
            <option value="meesho">Meesho</option>
            <option value="myntra">Myntra</option>
            <option value="ebay">eBay</option>
          </select>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by potential score"
            value={String(minScore)}
            onChange={(e) => setMinScore(Number(e.target.value))}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="0">All Scores (0–100)</option>
            <option value="85">Priority A (85+)</option>
            <option value="70">High Potential (70+)</option>
            <option value="55">Watchlist+ (55+)</option>
          </select>

          <select
            aria-label="Filter by trend direction"
            value={trendDirection}
            onChange={(e) => setTrendDirection(e.target.value as "all" | TrendDirection)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="all">All Trends</option>
            <option value="rising">Rising</option>
            <option value="steady">Steady</option>
            <option value="falling">Falling</option>
            <option value="insufficient_data">Insufficient Data</option>
          </select>

          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ProductSortKey)}
            className="h-9 rounded-lg border border-slate-200 bg-slate-900 text-white px-2.5 text-xs font-medium"
          >
            <option value="highest_potential">Sort: Highest Potential</option>
            <option value="highest_verified_sales">Sort: Verified Sales Evidence</option>
            <option value="fastest_rising">Sort: Fastest Rising</option>
            <option value="best_price_opportunity">Sort: Best Price Opportunity</option>
            <option value="most_recently_discovered">Sort: Recently Discovered</option>
          </select>

          <input
            type="number"
            min={0}
            placeholder="Min ₹ Price"
            aria-label="Minimum price"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
          />

          <input
            type="number"
            min={0}
            placeholder="Max ₹ Price"
            aria-label="Maximum price"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
          />

          <select
            aria-label="Filter by rating"
            value={String(minRating)}
            onChange={(e) => setMinRating(Number(e.target.value))}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="0">Any Rating</option>
            <option value="4.5">4.5★ & up</option>
            <option value="4">4.0★ & up</option>
            <option value="3.5">3.5★ & up</option>
          </select>

          <select
            aria-label="Filter by availability"
            value={availability}
            onChange={(e) => setAvailability(e.target.value as "all" | Availability)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="all">All Availability</option>
            <option value="in_stock">In Stock</option>
            <option value="low_stock">Low Stock</option>
            <option value="out_of_stock">Out of Stock</option>
            <option value="unknown">Unknown</option>
          </select>

          <select
            aria-label="Filter by data confidence"
            value={String(minConfidence)}
            onChange={(e) => setMinConfidence(Number(e.target.value))}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="0">Any Confidence</option>
            <option value="80">80%+ Confidence</option>
            <option value="60">60%+ Confidence</option>
          </select>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {filtered.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <Filter className="h-8 w-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-700">
              No products match the current filters.
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Import authorised CSV data in Marketplace Sources, lower the score threshold (currently{" "}
              {minScore}+), or enable the development DEMO sandbox in the top bar to preview workflows.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((product, index) => (
              <div
                key={product.id}
                className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <span className="text-xs font-mono text-slate-400 w-6 pt-1 shrink-0 tabular-nums">
                    #{index + 1}
                  </span>

                  <div className="h-14 w-14 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                    {product.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-[10px] text-slate-400">No Img</span>
                    )}
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {product.isDemo && <Badge variant="demo">DEMO</Badge>}
                      <ChannelBadge channel={product.channel} />
                      <MarketplaceBadge marketplace={product.marketplace} />
                      <RankingBandBadge
                        band={product.score.rankingBand}
                        score={product.score.overallScore}
                      />
                      <AvailabilityBadge availability={product.availability} />
                    </div>

                    <Link
                      href={`/products/${encodeURIComponent(product.id)}${product.isDemo ? "?demo=1" : ""}`}
                      className="block text-sm font-semibold text-slate-900 hover:underline truncate"
                    >
                      {product.name}
                    </Link>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
                      <span className="font-semibold text-slate-900">
                        {formatInr(product.currentPrice)}
                      </span>
                      {product.previousPrice && product.previousPrice > (product.currentPrice ?? 0) && (
                        <span className="line-through text-slate-400">
                          {formatInr(product.previousPrice)}
                        </span>
                      )}
                      {product.discountPercentage !== null && (
                        <span className="text-emerald-700 font-medium">
                          {Math.round(product.discountPercentage)}% off
                        </span>
                      )}
                      <span>
                        {product.rating !== null ? `${product.rating.toFixed(1)}★` : "Rating N/A"} (
                        {product.reviewCount !== null
                          ? `${product.reviewCount.toLocaleString("en-IN")} reviews`
                          : "reviews N/A"}
                        )
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                        Confidence {product.score.dataConfidence}%
                      </span>
                      <TrendIndicator
                        direction={product.score.trendDirection}
                        delta={product.score.scoreDelta}
                      />
                      <span className="text-slate-400">
                        Updated {formatRelativeHours(product.lastUpdatedAt)}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 line-clamp-1">
                      {product.score.positiveSignals[0] ?? product.score.explanation}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-9 md:pl-0">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={queuedId === product.id}
                    onClick={() => handleQuickQueue(product)}
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    {queuedId === product.id ? "Queuing..." : "Queue Video"}
                  </Button>
                  <Link
                    href={`/products/${encodeURIComponent(product.id)}${product.isDemo ? "?demo=1" : ""}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 h-8 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    Inspect
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
