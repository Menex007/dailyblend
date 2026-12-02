"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Copy, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PromotionQueueItem, PromotionStatus } from "@/lib/types/domain";
import { ChannelBadge, MarketplaceBadge } from "./score-badges";

const STAGES: PromotionStatus[] = [
  "Discovered",
  "Shortlisted",
  "Researching",
  "Ready to Create",
  "Video Created",
  "Published",
  "Performing",
  "Archived",
];

export function PromotionQueueClient({ items }: { items: PromotionQueueItem[] }) {
  const router = useRouter();
  const [filterStage, setFilterStage] = useState<"all" | PromotionStatus>("all");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visible = items.filter((item) =>
    filterStage === "all" ? true : item.status === filterStage,
  );

  async function handleStatusChange(promotionId: string, status: PromotionStatus) {
    setUpdatingId(promotionId);
    try {
      await fetch("/api/promotions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promotionId, status }),
      });
      router.refresh();
    } finally {
      setUpdatingId(null);
    }
  }

  async function copyCaption(item: PromotionQueueItem) {
    await navigator.clipboard.writeText(item.captionDraft);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Video Promotion Workflow
        </h1>
        <p className="text-sm text-slate-500">
          Manage short-video scripts, hooks, physical demonstration flags, compliance checks, and publication status across all 8 pipeline stages.
        </p>
      </div>

      {/* Stage Filter Strip */}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={filterStage === "all" ? "default" : "outline"}
          onClick={() => setFilterStage("all")}
        >
          All ({items.length})
        </Button>
        {STAGES.map((stage) => {
          const count = items.filter((i) => i.status === stage).length;
          return (
            <Button
              key={stage}
              size="sm"
              variant={filterStage === stage ? "default" : "outline"}
              onClick={() => setFilterStage(stage)}
            >
              {stage} ({count})
            </Button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <Video className="h-8 w-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-700">
              No items in this workflow stage yet.
            </p>
            <p className="text-xs text-slate-500">
              Click &ldquo;Queue Video&rdquo; on any high-potential product to auto-generate a hook, structure, and compliance-checked caption draft.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {visible.map((item) => (
            <Card key={item.id} className="gsap-reveal">
              <CardHeader className="pb-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.isDemo && <Badge variant="demo">DEMO</Badge>}
                      <ChannelBadge channel={item.channel} />
                      <MarketplaceBadge marketplace={item.marketplace} />
                      {item.needsPhysicalDemo && (
                        <Badge variant="warning">
                          <AlertTriangle className="h-3 w-3" />
                          Physical Footage Needed
                        </Badge>
                      )}
                      {item.complianceVerified && (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" />
                          Disclosure Rule Checked
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="text-base">
                      <Link
                        href={`/products/${encodeURIComponent(item.productId)}${item.isDemo ? "?demo=1" : ""}`}
                        className="hover:underline"
                      >
                        {item.productName}
                      </Link>
                    </CardTitle>
                    <CardDescription>{item.videoConcept}</CardDescription>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Promotion status for ${item.productName}`}
                      value={item.status}
                      disabled={updatingId === item.id}
                      onChange={(e) =>
                        handleStatusChange(item.id, e.target.value as PromotionStatus)
                      }
                      className="h-9 rounded-lg border border-slate-200 bg-slate-900 text-white px-3 text-xs font-medium"
                    >
                      {STAGES.map((stage) => (
                        <option key={stage} value={stage}>
                          {stage}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
                <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 space-y-2">
                  <p className="font-semibold text-slate-900">Video Hook &amp; 4-Beat Structure</p>
                  <p className="text-slate-700 italic">&ldquo;{item.videoHook}&rdquo;</p>
                  <ul className="list-disc pl-4 text-slate-600 space-y-1">
                    {item.videoStructure.map((beat) => (
                      <li key={beat}>{beat}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-900">Caption Draft &amp; CTA</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copyCaption(item)}
                    >
                      <Copy className="h-3 w-3" />
                      {copiedId === item.id ? "Copied" : "Copy"}
                    </Button>
                  </div>
                  <p className="text-slate-700 whitespace-pre-wrap">{item.captionDraft}</p>
                  <p className="text-slate-500">
                    <span className="font-semibold">CTA:</span> {item.callToAction}
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 space-y-2">
                  <p className="font-semibold text-slate-900">Compliance &amp; Performance</p>
                  <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                    {item.complianceNotes}
                  </p>
                  <div className="grid grid-cols-2 gap-2 pt-1 tabular-nums">
                    <div>
                      <p className="text-slate-400">Views</p>
                      <p className="font-semibold text-slate-900">
                        {item.views.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Link Clicks</p>
                      <p className="font-semibold text-slate-900">
                        {item.linkClicks.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Conversions</p>
                      <p className="font-semibold text-slate-900">{item.conversions}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Revenue</p>
                      <p className="font-semibold text-emerald-700">₹{item.revenueInr}</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
