"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  Copy,
  ExternalLink,
  Film,
  Info,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { generateVideoConceptDraft, type VideoConceptDraft } from "@/lib/promotion/concept-generator";
import type { ProductRecord } from "@/lib/types/domain";
import { formatInr, formatRelativeHours } from "@/lib/utils";
import {
  AvailabilityBadge,
  ChannelBadge,
  MarketplaceBadge,
  RankingBandBadge,
  TrendIndicator,
} from "./score-badges";

export function ProductDetailClient({ product }: { product: ProductRecord }) {
  const router = useRouter();
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [videoConcept, setVideoConcept] = useState<VideoConceptDraft | null>(null);

  async function copyText(label: string, value: string | null) {
    if (!value) {
      setActionMessage(`${label} is unavailable for this product.`);
      return;
    }
    await navigator.clipboard.writeText(value);
    setCopiedLabel(label);
    setActionMessage(`${label} copied to clipboard.`);
    setTimeout(() => setCopiedLabel(null), 2000);
  }

  async function handleQueueAction(status: "Shortlisted" | "Published") {
    setBusyAction(status);
    try {
      const res = await fetch("/api/promotions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          status,
          includeDemo: product.isDemo,
        }),
      });
      if (res.ok) {
        setActionMessage(
          status === "Published"
            ? "Marked as Posted in Promotion Queue."
            : "Added to Video Promotion Queue.",
        );
        router.refresh();
      } else {
        setActionMessage("Could not update Promotion Queue.");
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleArchive() {
    setBusyAction("archive");
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(product.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: true }),
      });
      if (res.ok) {
        setActionMessage("Product archived from active recommendations.");
        router.refresh();
      }
    } finally {
      setBusyAction(null);
    }
  }

  function handleGenerateVideoConcept() {
    const draft = generateVideoConceptDraft({
      name: product.name,
      category: product.category,
      channel: product.channel ?? "daily_blendd",
      marketplace: product.marketplace,
      currentPrice: product.currentPrice,
      discountPercentage: product.discountPercentage,
      rating: product.rating,
    });
    setVideoConcept(draft);
    setActionMessage("Generated rule-compliant video concept draft below.");
  }

  const priceChartData = product.priceHistory.map((pt) => ({
    date: pt.recordedAt.slice(0, 10),
    price: pt.price,
  }));

  const trendChartData = product.trendHistory.map((pt) => ({
    date: pt.recordedAt.slice(0, 10),
    score: pt.overallScore,
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/overview"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Overview
        </Link>
        <span className="text-xs text-slate-500">
          Last updated {formatRelativeHours(product.lastUpdatedAt)} ({product.lastUpdatedAt.slice(0, 16).replace("T", " ")} UTC)
        </span>
      </div>

      {/* Product Hero Header */}
      <Card className="gsap-reveal">
        <CardContent className="p-6 flex flex-col lg:flex-row gap-6">
          <div className="h-48 w-48 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
            {product.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
            ) : (
              <span className="text-xs text-slate-400">No Product Image</span>
            )}
          </div>

          <div className="flex-1 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {product.isDemo && <Badge variant="demo">DEMO SANDBOX</Badge>}
              <ChannelBadge channel={product.channel} />
              <MarketplaceBadge marketplace={product.marketplace} />
              <RankingBandBadge band={product.score.rankingBand} score={product.score.overallScore} />
              <AvailabilityBadge availability={product.availability} />
              <Badge variant="default">Confidence {product.score.dataConfidence}%</Badge>
            </div>

            <div>
              <h1 className="text-xl font-bold text-slate-900">{product.name}</h1>
              <p className="text-xs text-slate-500 mt-1">
                ID: <span className="font-mono">{product.externalProductId}</span> · Category:{" "}
                {product.category}
                {product.subcategory ? ` › ${product.subcategory}` : ""} · Source:{" "}
                {product.sourceAttribution}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm tabular-nums">
              <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
                <p className="text-[11px] text-slate-500">Current Price</p>
                <p className="font-bold text-slate-900 text-base">
                  {formatInr(product.currentPrice)}
                </p>
                {product.mrp && (
                  <p className="text-[11px] text-slate-400">
                    MRP {formatInr(product.mrp)}
                    {product.discountPercentage !== null ? ` (${Math.round(product.discountPercentage)}% off)` : ""}
                  </p>
                )}
              </div>

              <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
                <p className="text-[11px] text-slate-500">Rating &amp; Reviews</p>
                <p className="font-bold text-slate-900 text-base">
                  {product.rating !== null ? `${product.rating.toFixed(1)}★` : "Unavailable"}
                </p>
                <p className="text-[11px] text-slate-500">
                  {product.reviewCount !== null
                    ? `${product.reviewCount.toLocaleString("en-IN")} reviews`
                    : "Review count unavailable"}
                </p>
              </div>

              <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
                <p className="text-[11px] text-slate-500">Verified Sales Evidence</p>
                <p className="font-bold text-slate-900 text-base">
                  {product.verifiedOrderCount !== null
                    ? `${product.verifiedOrderCount.toLocaleString("en-IN")} orders`
                    : "Unavailable"}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {product.verifiedOrderEvidence ?? "No verified report attached"}
                </p>
              </div>

              <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
                <p className="text-[11px] text-slate-500">Affiliate Commission</p>
                <p className="font-bold text-slate-900 text-base">
                  {product.affiliateCommissionRate !== null
                    ? `${product.affiliateCommissionRate}%`
                    : "Unavailable"}
                </p>
                <TrendIndicator
                  direction={product.score.trendDirection}
                  delta={product.score.scoreDelta}
                />
              </div>
            </div>

            {/* Required 7 Product Detail Actions */}
            <div className="flex flex-wrap gap-2 pt-1">
              <a
                href={product.productUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 h-9 text-xs font-medium text-white hover:bg-slate-800"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Marketplace
              </a>

              <Button
                variant="outline"
                size="sm"
                onClick={() => copyText("Product link", product.productUrl)}
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedLabel === "Product link" ? "Copied!" : "Copy Product Link"}
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => copyText("Affiliate link", product.affiliateLink)}
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedLabel === "Affiliate link" ? "Copied!" : "Copy Affiliate Link"}
              </Button>

              <Button
                variant="daily"
                size="sm"
                disabled={busyAction === "Shortlisted"}
                onClick={() => handleQueueAction("Shortlisted")}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Add to Promotion Queue
              </Button>

              <Button
                variant="secondary"
                size="sm"
                disabled={busyAction === "Published"}
                onClick={() => handleQueueAction("Published")}
              >
                <Send className="h-3.5 w-3.5" />
                Mark as Posted
              </Button>

              <Button
                variant="tara"
                size="sm"
                onClick={handleGenerateVideoConcept}
              >
                <Film className="h-3.5 w-3.5" />
                Generate Video Concept
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={busyAction === "archive"}
                onClick={handleArchive}
              >
                <Archive className="h-3.5 w-3.5" />
                Archive Product
              </Button>
            </div>

            {actionMessage && (
              <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                {actionMessage}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Generated Video Concept Panel */}
      {videoConcept && (
        <Card className="border-rose-200 bg-rose-50/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Film className="h-4 w-4 text-rose-600" />
              Generated Video Concept Draft
            </CardTitle>
            <CardDescription>{videoConcept.complianceNotes}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {videoConcept.needsPhysicalDemo && (
              <Badge variant="warning">
                Physical Demonstration Footage Recommended Before Publishing
              </Badge>
            )}
            <div>
              <p className="text-xs font-semibold text-slate-700">Hook</p>
              <p className="text-slate-900">{videoConcept.videoHook}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-700">Suggested Video Structure</p>
              <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                {videoConcept.videoStructure.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-700">Caption Draft &amp; Hashtags</p>
              <pre className="whitespace-pre-wrap rounded-lg bg-white border border-slate-200 p-3 text-xs text-slate-800 font-sans">
                {videoConcept.captionDraft}
              </pre>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Charts: Price History & Trend Score History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Price History (INR)</CardTitle>
            <CardDescription>Tracked price snapshots over time</CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            {priceChartData.length === 0 ? (
              <p className="text-xs text-slate-500">No historical price snapshots recorded yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={priceChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="price" stroke="#0f172a" strokeWidth={2} dot />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Trend Score History</CardTitle>
            <CardDescription>100-point score evolution across snapshots</CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            {trendChartData.length === 0 ? (
              <p className="text-xs text-slate-500">Insufficient snapshots to chart trend trajectory.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#059669"
                    fill="#d1fae5"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Explainable 100-Point Scoring Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Explainable 100-Point Score Breakdown</CardTitle>
          <CardDescription>{product.score.explanation}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {product.score.factorBreakdown.map((factor) => (
              <div
                key={factor.key}
                className="rounded-lg border border-slate-200 p-3.5 space-y-1.5 bg-slate-50/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900">{factor.label}</span>
                    <Badge variant={factor.kind === "verified_fact" ? "success" : "priorityB"}>
                      {factor.kind === "verified_fact" ? "Verified Fact" : "Estimated Indicator"}
                    </Badge>
                  </div>
                  <span className="text-xs font-mono font-semibold tabular-nums">
                    {factor.isAvailable && factor.awardedPoints !== null
                      ? `${factor.awardedPoints} / ${factor.maxPoints}`
                      : `Unavailable (0 / ${factor.maxPoints})`}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{factor.rationale}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-1.5">
              <p className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Positive Signals
              </p>
              <ul className="text-xs text-emerald-800 space-y-1 list-disc pl-4">
                {product.score.positiveSignals.length > 0 ? (
                  product.score.positiveSignals.map((sig) => <li key={sig}>{sig}</li>)
                ) : (
                  <li>None recorded yet</li>
                )}
              </ul>
            </div>

            <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-3.5 space-y-1.5">
              <p className="text-xs font-semibold text-rose-900 flex items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5" />
                Negative / Risk Signals
              </p>
              <ul className="text-xs text-rose-800 space-y-1 list-disc pl-4">
                {product.score.negativeSignals.length > 0 ? (
                  product.score.negativeSignals.map((sig) => <li key={sig}>{sig}</li>)
                ) : (
                  <li>No negative flags</li>
                )}
              </ul>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
              <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <Info className="h-3.5 w-3.5" />
                Unavailable Metrics (Not Fabricated)
              </p>
              <ul className="text-xs text-slate-600 space-y-1 list-disc pl-4">
                {product.score.unavailableMetrics.length > 0 ? (
                  product.score.unavailableMetrics.map((m) => <li key={m}>{m}</li>)
                ) : (
                  <li>All scoring metrics present</li>
                )}
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
