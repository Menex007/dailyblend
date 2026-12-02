"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Flame, Layers, Sparkles, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { MarketplaceHealth, ProductRecord, TrendSignalRecord } from "@/lib/types/domain";
import { formatInr, formatRelativeHours } from "@/lib/utils";
import { OverviewCharts } from "./overview-charts";
import { ProductExplorer } from "./product-explorer";
import { RankingBandBadge } from "./score-badges";

interface OverviewClientProps {
  products: ProductRecord[];
  health: MarketplaceHealth[];
  trendSignals: TrendSignalRecord[];
  mode: "supabase_live" | "local_live" | "demo_sandbox";
  referenceNowMs: number;
}

export function OverviewClient({
  products,
  health,
  trendSignals,
  mode,
  referenceNowMs,
}: OverviewClientProps) {
  const activeProducts = products.filter((p) => !p.isArchived);
  const newDiscoveries = activeProducts.filter(
    (p) => referenceNowMs - Date.parse(p.firstDiscoveredAt) <= 48 * 3_600_000,
  );
  const highPotential = activeProducts.filter((p) => p.score.overallScore >= 70);
  const risingProducts = activeProducts.filter((p) => p.score.trendDirection === "rising");
  const needsReview = activeProducts.filter(
    (p) => p.needsChannelReview || p.score.dataConfidence < 60,
  );

  const taraTop20 = activeProducts
    .filter((p) => p.channel === "tara_trends" && p.score.overallScore >= 55)
    .sort((a, b) => b.score.overallScore - a.score.overallScore)
    .slice(0, 20);

  const dailyTop20 = activeProducts
    .filter((p) => p.channel === "daily_blendd" && p.score.overallScore >= 55)
    .sort((a, b) => b.score.overallScore - a.score.overallScore)
    .slice(0, 20);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Intelligence Overview
          </h1>
          <p className="text-sm text-slate-500">
            High-potential affiliate opportunities for Tara Trends &amp; Daily Blendd (default filter: score 70+).
          </p>
        </div>
        {mode === "local_live" && activeProducts.length === 0 && (
          <Link
            href="/sources"
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 w-fit"
          >
            Import Live Marketplace CSV
          </Link>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="gsap-kpi">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Total Tracked</p>
            <p className="text-2xl font-bold tabular-nums mt-1">{activeProducts.length}</p>
          </CardContent>
        </Card>
        <Card className="gsap-kpi">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">New Discoveries (48h)</p>
            <p className="text-2xl font-bold tabular-nums mt-1 text-sky-700">
              {newDiscoveries.length}
            </p>
          </CardContent>
        </Card>
        <Card className="gsap-kpi">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <Flame className="h-3.5 w-3.5 text-amber-600" />
              High Potential (70+)
            </p>
            <p className="text-2xl font-bold tabular-nums mt-1 text-amber-700">
              {highPotential.length}
            </p>
          </CardContent>
        </Card>
        <Card className="gsap-kpi">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
              Rising Products
            </p>
            <p className="text-2xl font-bold tabular-nums mt-1 text-emerald-700">
              {risingProducts.length}
            </p>
          </CardContent>
        </Card>
        <Card className="gsap-kpi col-span-2 md:col-span-1">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
              Needing Review
            </p>
            <p className="text-2xl font-bold tabular-nums mt-1 text-rose-700">
              {needsReview.length}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Source Health & Freshness Bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 gsap-reveal">
        {health.map((source) => (
          <Card key={source.marketplace}>
            <CardContent className="p-4 flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-semibold text-slate-900">
                    {source.displayName}
                  </span>
                  <Badge
                    variant={
                      source.status === "error"
                        ? "danger"
                        : source.status === "unconfigured"
                          ? "warning"
                          : source.status === "connected"
                            ? "success"
                            : "priorityB"
                    }
                  >
                    {source.status === "connected"
                      ? source.isFresh
                        ? "LIVE"
                        : "STALE"
                      : source.status === "unconfigured"
                        ? "UNAVAILABLE"
                        : source.status === "error"
                          ? "ERROR"
                          : "CSV / MANUAL"}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500">
                  Imported {source.importedProductsCount} · Verified ₹ {source.verifiedPriceCount} ·{" "}
                  {formatRelativeHours(source.latestObservationAt ?? source.lastSuccessfulSyncAt)}
                </p>
              </div>
              {source.isFresh ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <Link href="/sources" className="text-xs font-medium text-slate-700 underline shrink-0">
                  Sources
                </Link>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {trendSignals.length > 0 && (
        <Card className="border-sky-200 bg-sky-50/40 gsap-reveal">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm">
                Live Google Trends India Search Signals ({trendSignals.length})
              </CardTitle>
              <CardDescription>
                Search-interest velocity only — never treated as verified product sales
              </CardDescription>
            </div>
            <Link href="/sources" className="text-xs font-medium text-sky-800 hover:underline">
              Inspect All
            </Link>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2 pt-1">
            {trendSignals.slice(0, 8).map((sig) => (
              <Badge key={sig.id} variant="default" className="bg-white">
                {sig.keyword} ({sig.approxTrafficLabel})
              </Badge>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Recharts Visualizations */}
      <OverviewCharts products={activeProducts} />

      {/* Top 20 Dual Channel Leaderboards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 gsap-reveal">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-1.5 text-rose-700">
                <Sparkles className="h-4 w-4" />
                Tara Trends — Top 20 Ranking
              </CardTitle>
              <CardDescription>Fashion, ethnic, western, beauty, footwear &amp; jewellery</CardDescription>
            </div>
            <Link href="/tara-trends" className="text-xs font-medium text-rose-700 hover:underline">
              Full View
            </Link>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 pt-0">
            {taraTop20.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No Tara Trends products ranked yet.</p>
            ) : (
              taraTop20.slice(0, 6).map((item, i) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/products/${encodeURIComponent(item.id)}${item.isDemo ? "?demo=1" : ""}`}
                      className="text-xs font-medium text-slate-900 hover:underline truncate block"
                    >
                      {i + 1}. {item.name}
                    </Link>
                    <p className="text-[11px] text-slate-500">
                      {item.marketplace.toUpperCase()} · {formatInr(item.currentPrice)} · Conf{" "}
                      {item.score.dataConfidence}%
                    </p>
                  </div>
                  <RankingBandBadge band={item.score.rankingBand} score={item.score.overallScore} />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-1.5 text-emerald-700">
                <Layers className="h-4 w-4" />
                Daily Blendd — Top 20 Ranking
              </CardTitle>
              <CardDescription>Kitchen, home, cleaning, storage, gadgets &amp; utility</CardDescription>
            </div>
            <Link href="/daily-blendd" className="text-xs font-medium text-emerald-700 hover:underline">
              Full View
            </Link>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 pt-0">
            {dailyTop20.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No Daily Blendd products ranked yet.</p>
            ) : (
              dailyTop20.slice(0, 6).map((item, i) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/products/${encodeURIComponent(item.id)}${item.isDemo ? "?demo=1" : ""}`}
                      className="text-xs font-medium text-slate-900 hover:underline truncate block"
                    >
                      {i + 1}. {item.name}
                    </Link>
                    <p className="text-[11px] text-slate-500">
                      {item.marketplace.toUpperCase()} · {formatInr(item.currentPrice)} · Conf{" "}
                      {item.score.dataConfidence}%
                    </p>
                  </div>
                  <RankingBandBadge band={item.score.rankingBand} score={item.score.overallScore} />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Default High-Potential Explorer (Score >= 70) */}
      <ProductExplorer
        products={activeProducts}
        title="High-Potential Product Radar (Score 70+)"
        subtitle="Filtered by default to Priority A (85–100) and Priority B (70–84) opportunities."
        defaultMinScore={70}
        defaultSort="highest_potential"
      />
    </div>
  );
}
