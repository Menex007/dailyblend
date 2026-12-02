"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  TrendingUp,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { SyncJobRecord } from "@/lib/data/workspace-store";
import type { MarketplaceHealth, MarketplaceSlug, TrendSignalRecord } from "@/lib/types/domain";
import { formatRelativeHours } from "@/lib/utils";
import { ChannelBadge } from "./score-badges";

const SAMPLE_CSV = `external_product_id,name,category,subcategory,product_url,current_price,mrp,rating,review_count,availability,affiliate_commission_rate,verified_order_count
MS-SAMPLE-101,3-Layer Foldable Wardrobe Storage Organizer Box,Storage & Organisation,Wardrobe,https://www.meesho.com/sample-wardrobe-organizer/p/101,599,1299,4.4,1420,in_stock,11,210
MS-SAMPLE-102,Embroidered Cotton Chikankari Straight Kurti,Ethnic Wear,Kurtis,https://www.meesho.com/sample-chikankari-kurti/p/102,749,1599,4.3,980,in_stock,12,140`;

interface SourcesClientProps {
  mode: "supabase_live" | "local_live" | "demo_sandbox";
  health: MarketplaceHealth[];
  recentJobs: SyncJobRecord[];
  trendSignals: TrendSignalRecord[];
  trendsLastSyncedAt: string | null;
  trendsStatusMessage: string;
}

function getSourceStateBadge(source: MarketplaceHealth) {
  if (source.status === "error") return <Badge variant="danger">ERROR</Badge>;
  if (source.status === "unconfigured") return <Badge variant="warning">UNAVAILABLE</Badge>;
  if (source.status === "connected" && !source.isFresh && source.lastSuccessfulSyncAt) {
    return <Badge variant="warning">STALE</Badge>;
  }
  if (source.status === "connected") return <Badge variant="success">LIVE</Badge>;
  return <Badge variant="priorityB">CSV / MANUAL</Badge>;
}

export function SourcesClient({
  mode,
  health,
  recentJobs,
  trendSignals,
  trendsLastSyncedAt,
  trendsStatusMessage,
}: SourcesClientProps) {
  const router = useRouter();
  const [csvMarketplace, setCsvMarketplace] = useState<MarketplaceSlug>("meesho");
  const [csvText, setCsvText] = useState<string>("");
  const [csvStatus, setCsvStatus] = useState<string | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);

  const [manualMarketplace, setManualMarketplace] = useState<MarketplaceSlug>("myntra");
  const [manualId, setManualId] = useState("");
  const [manualName, setManualName] = useState("");
  const [manualCategory, setManualCategory] = useState("");
  const [manualUrl, setManualUrl] = useState("");
  const [manualPrice, setManualPrice] = useState("");
  const [manualMrp, setManualMrp] = useState("");
  const [manualRating, setManualRating] = useState("");
  const [manualReviews, setManualReviews] = useState("");
  const [manualAffiliateUrl, setManualAffiliateUrl] = useState("");
  const [manualStatus, setManualStatus] = useState<string | null>(null);
  const [savingManual, setSavingManual] = useState(false);

  const [syncingTrends, setSyncingTrends] = useState(false);
  const [trendsFeedback, setTrendsFeedback] = useState<string | null>(null);

  const connectedCount =
    health.filter((s) => s.status === "connected" || s.status === "csv_only").length +
    (trendSignals.length > 0 ? 1 : 0);
  const disconnectedCount = health.filter(
    (s) => s.status === "unconfigured" || s.status === "error",
  ).length;

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  }

  function downloadSampleCsv() {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "trend-radar-sample-import.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleSyncTrends() {
    setSyncingTrends(true);
    setTrendsFeedback(null);
    try {
      const res = await fetch("/api/trends/sync", { method: "POST" });
      const data = await res.json();
      setTrendsFeedback(data.message ?? "Google Trends sync completed.");
      router.refresh();
    } catch {
      setTrendsFeedback("Failed to reach Google Trends RSS endpoint.");
    } finally {
      setSyncingTrends(false);
    }
  }

  async function handleCsvSubmit(e: React.FormEvent) {
    e.preventDefault();
    setImportingCsv(true);
    setCsvStatus(null);
    try {
      const res = await fetch("/api/import/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marketplace: csvMarketplace, csvText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCsvStatus(`Import failed: ${data.error ?? "Invalid CSV"}`);
      } else {
        setCsvStatus(
          `Imported ${data.ingestion.inserted} new, updated ${data.ingestion.updated}, skipped ${data.ingestion.skippedDuplicate} duplicates, rejected ${data.rowErrors?.length ?? 0}.`,
        );
        router.refresh();
      }
    } finally {
      setImportingCsv(false);
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSavingManual(true);
    setManualStatus(null);
    try {
      const res = await fetch("/api/import/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          marketplace: manualMarketplace,
          externalProductId: manualId,
          name: manualName,
          category: manualCategory,
          productUrl: manualUrl,
          currentPrice: manualPrice ? Number(manualPrice) : null,
          mrp: manualMrp ? Number(manualMrp) : null,
          rating: manualRating ? Number(manualRating) : null,
          reviewCount: manualReviews ? Number(manualReviews) : null,
          affiliateLink: manualAffiliateUrl || null,
          availability: "in_stock",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setManualStatus(`Failed: ${data.error ?? "Check product URL and fields"}`);
      } else {
        setManualStatus(
          `Saved "${manualName}" (${data.ingestion.inserted} inserted, ${data.ingestion.updated} updated).`,
        );
        setManualId("");
        setManualName("");
        setManualUrl("");
        router.refresh();
      }
    } finally {
      setSavingManual(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Marketplace Sources &amp; Live Ingestion
          </h1>
          <p className="text-sm text-slate-500">
            Source health, API quota posture, rejected-record auditing, Google Trends India RSS, and authorised CSV/manual imports.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={mode === "demo_sandbox" ? "demo" : "success"}>
            {mode === "demo_sandbox" ? "DEMO VIEW" : "LIVE PIPELINE"}
          </Badge>
          <Badge variant="success">Active Sources: {connectedCount}</Badge>
          <Badge variant="warning">Unconfigured/Offline: {disconnectedCount}</Badge>
        </div>
      </div>

      {/* Live Google Trends India RSS Panel */}
      <Card className="border-sky-200 bg-sky-50/30 gsap-reveal">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-sky-700" />
                Google Trends — Trending Now RSS (India)
              </CardTitle>
              <Badge variant={trendSignals.length > 0 ? "success" : "priorityB"}>
                {trendSignals.length > 0 ? "LIVE RSS" : "READY"}
              </Badge>
              <Badge variant="default">Search Signals Only (Not Sales)</Badge>
            </div>
            <CardDescription className="mt-1">
              Endpoint: <code>trends.google.com/trending/rss?geo=IN</code> · Official Google Trends Alpha API is application-gated. Last sync:{" "}
              {formatRelativeHours(trendsLastSyncedAt)} · {trendsStatusMessage}
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={syncingTrends}
            onClick={handleSyncTrends}
            className="shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingTrends ? "animate-spin" : ""}`} />
            {syncingTrends ? "Syncing..." : "Sync Google Trends India Now"}
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {trendsFeedback && (
            <p className="text-xs font-medium text-sky-900 bg-white border border-sky-200 rounded-lg px-3 py-2">
              {trendsFeedback}
            </p>
          )}
          {trendSignals.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {trendSignals.slice(0, 9).map((sig) => (
                <div
                  key={sig.id}
                  className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 truncate">{sig.keyword}</span>
                    <Badge variant="priorityB" className="tabular-nums">
                      {sig.approxTrafficLabel}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    {sig.matchedChannel ? (
                      <ChannelBadge channel={sig.matchedChannel} />
                    ) : (
                      <Badge variant="default">General India Search</Badge>
                    )}
                    <span className="text-[11px] text-slate-400">
                      {formatRelativeHours(sig.observedAt)}
                    </span>
                  </div>
                  {sig.newsHeadline && (
                    <p className="text-[11px] text-slate-600 line-clamp-2">{sig.newsHeadline}</p>
                  )}
                  {sig.newsUrl && (
                    <a
                      href={sig.newsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-sky-700 hover:underline"
                    >
                      Source Context
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-600">
              Click &ldquo;Sync Google Trends India Now&rdquo; to pull live Indian search signals (or wait for the 2-hour scheduled sync).
            </p>
          )}
        </CardContent>
      </Card>

      {/* Marketplace Adapter Health Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 gsap-reveal">
        {health.map((source) => (
          <Card key={source.marketplace}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base">{source.displayName}</CardTitle>
                {getSourceStateBadge(source)}
              </div>
              <CardDescription>
                Mode: {source.authMode.replaceAll("_", " ")} · Reliability {source.reliabilityScore}% ·{" "}
                {source.quotaNote}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg bg-slate-50 p-2.5 border border-slate-100 tabular-nums">
                <div>
                  <p className="text-slate-400">Last Success</p>
                  <p className="font-medium text-slate-800">
                    {formatRelativeHours(source.lastSuccessfulSyncAt)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Latest Obs</p>
                  <p className="font-medium text-slate-800">
                    {formatRelativeHours(source.latestObservationAt)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Imported / Verified ₹</p>
                  <p className="font-medium text-slate-800">
                    {source.importedProductsCount} / {source.verifiedPriceCount}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Rejected Rows</p>
                  <p className="font-medium text-slate-800">{source.rejectedRecordsCount}</p>
                </div>
              </div>

              {source.missingRequirements.length > 0 && (
                <div className="space-y-1">
                  <p className="font-semibold text-amber-800 flex items-center gap-1">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Credential / Eligibility Requirements
                  </p>
                  <ul className="list-disc pl-4 text-slate-600 space-y-1">
                    {source.missingRequirements.map((req) => (
                      <li key={req}>{req}</li>
                    ))}
                  </ul>
                </div>
              )}

              {source.lastErrorMessage && (
                <p className="text-red-600 bg-red-50 border border-red-200 rounded-md p-2">
                  {source.lastErrorMessage}
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Importers: CSV + Manual */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 gsap-reveal">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4" />
                  Authorised CSV Importer
                </CardTitle>
                <CardDescription>
                  Upload or paste CSV exports from Meesho, Myntra, Flipkart, or eBay.
                </CardDescription>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={downloadSampleCsv}>
                <Download className="h-3.5 w-3.5" />
                Template CSV
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCsvSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Marketplace
                  </label>
                  <select
                    aria-label="CSV Marketplace"
                    value={csvMarketplace}
                    onChange={(e) => setCsvMarketplace(e.target.value as MarketplaceSlug)}
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="meesho">Meesho</option>
                    <option value="myntra">Myntra</option>
                    <option value="flipkart">Flipkart</option>
                    <option value="ebay">eBay</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Choose CSV File
                  </label>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleFileSelect}
                    className="block w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-200 file:text-xs file:bg-slate-50"
                  />
                </div>
              </div>

              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="Paste CSV rows here (with headers: external_product_id, name, category, product_url, current_price, mrp, rating, review_count, availability)..."
                className="w-full rounded-lg border border-slate-200 p-2.5 font-mono text-xs"
              />

              <div className="flex items-center gap-2">
                <Button type="submit" disabled={importingCsv || csvText.trim().length < 10}>
                  <Upload className="h-3.5 w-3.5" />
                  {importingCsv ? "Importing..." : "Import CSV to Live Radar"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setCsvText(SAMPLE_CSV)}
                >
                  Fill Sample Rows
                </Button>
              </div>

              {csvStatus && (
                <p className="text-xs font-medium text-slate-800 bg-slate-100 rounded-lg p-2.5 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  {csvStatus}
                </p>
              )}
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Manual Product &amp; Affiliate Link Entry
            </CardTitle>
            <CardDescription>
              Add creator-discovered items from Meesho Creator Club or Myntra Ultimate Glam Clan.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleManualSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  aria-label="Manual Marketplace"
                  value={manualMarketplace}
                  onChange={(e) => setManualMarketplace(e.target.value as MarketplaceSlug)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                >
                  <option value="myntra">Myntra</option>
                  <option value="meesho">Meesho</option>
                  <option value="flipkart">Flipkart</option>
                  <option value="ebay">eBay</option>
                </select>
                <input
                  required
                  value={manualId}
                  onChange={(e) => setManualId(e.target.value)}
                  placeholder="Product ID / SKU *"
                  className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs"
                />
                <input
                  required
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="Product Title *"
                  className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs sm:col-span-2"
                />
                <input
                  required
                  value={manualCategory}
                  onChange={(e) => setManualCategory(e.target.value)}
                  placeholder="Category (e.g., Kitchen Essentials, Ethnic Wear) *"
                  className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs"
                />
                <input
                  required
                  type="url"
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  placeholder="Original Product URL (https://...) *"
                  className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={manualPrice}
                  onChange={(e) => setManualPrice(e.target.value)}
                  placeholder="Current Price (₹)"
                  className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={manualMrp}
                  onChange={(e) => setManualMrp(e.target.value)}
                  placeholder="MRP (₹)"
                  className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs"
                />
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={5}
                  value={manualRating}
                  onChange={(e) => setManualRating(e.target.value)}
                  placeholder="Rating (0–5)"
                  className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={manualReviews}
                  onChange={(e) => setManualReviews(e.target.value)}
                  placeholder="Review Count"
                  className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs"
                />
                <input
                  type="url"
                  value={manualAffiliateUrl}
                  onChange={(e) => setManualAffiliateUrl(e.target.value)}
                  placeholder="Affiliate Link (https://..., optional)"
                  className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs sm:col-span-2"
                />
              </div>

              <Button type="submit" disabled={savingManual}>
                {savingManual ? "Saving..." : "Add & Score Product"}
              </Button>

              {manualStatus && (
                <p className="text-xs font-medium text-slate-800 bg-slate-100 rounded-lg p-2.5">
                  {manualStatus}
                </p>
              )}
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Sync Job Audit History */}
      <Card>
        <CardHeader>
          <CardTitle>Ingestion &amp; Sync History</CardTitle>
          <CardDescription>Recent CSV imports, manual entries, and scheduled cron runs</CardDescription>
        </CardHeader>
        <CardContent>
          {recentJobs.length === 0 ? (
            <p className="text-xs text-slate-500">No sync jobs executed yet in this session.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {recentJobs.map((job) => (
                <div key={job.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900">{job.jobType}</span>{" "}
                    <span className="text-slate-500">({job.marketplace})</span> · Triggered by{" "}
                    {job.triggeredBy}
                  </div>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span>+{job.itemsCreated} new</span>
                    <span>{job.itemsUpdated} updated</span>
                    <span>{job.itemsSkippedDuplicate} skipped</span>
                    <span>{job.itemsRejected} rejected</span>
                    <Badge variant={job.status === "succeeded" ? "success" : "warning"}>
                      {job.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
