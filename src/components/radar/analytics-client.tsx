"use client";

import React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { computeCalibrationMultiplier } from "@/lib/scoring/calibration";
import type { AffiliatePerformanceRecord } from "@/lib/types/domain";
import { formatInr } from "@/lib/utils";

export function AnalyticsClient({ records }: { records: AffiliatePerformanceRecord[] }) {
  const totals = records.reduce(
    (acc, row) => ({
      clicks: acc.clicks + row.clicks,
      orders: acc.orders + row.orders,
      cancellations: acc.cancellations + row.cancellations,
      gross: acc.gross + row.grossCommissionInr,
      net: acc.net + row.netEarningsInr,
    }),
    { clicks: 0, orders: 0, cancellations: 0, gross: 0, net: 0 },
  );

  const chartData = records.map((r) => ({
    label: `${r.marketplace.toUpperCase()} (${r.category})`,
    netEarnings: r.netEarningsInr,
    orders: r.orders,
    cancellations: r.cancellations,
  }));

  const calibrationSamples = (["flipkart", "meesho", "myntra", "ebay"] as const).map((mp) => ({
    marketplace: mp,
    ...computeCalibrationMultiplier(records, {
      marketplace: mp,
      channel: null,
      category: "General",
    }),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Affiliate Analytics &amp; Score Calibration
        </h1>
        <p className="text-sm text-slate-500">
          Track clicks, verified conversions, cancellations, and realized earnings to calibrate future product rankings.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="gsap-kpi">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Total Clicks</p>
            <p className="text-2xl font-bold tabular-nums mt-1">{totals.clicks.toLocaleString("en-IN")}</p>
          </CardContent>
        </Card>
        <Card className="gsap-kpi">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Verified Orders</p>
            <p className="text-2xl font-bold tabular-nums mt-1 text-emerald-700">{totals.orders}</p>
          </CardContent>
        </Card>
        <Card className="gsap-kpi">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Cancellations</p>
            <p className="text-2xl font-bold tabular-nums mt-1 text-rose-600">{totals.cancellations}</p>
          </CardContent>
        </Card>
        <Card className="gsap-kpi">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Gross Commission</p>
            <p className="text-2xl font-bold tabular-nums mt-1">{formatInr(totals.gross)}</p>
          </CardContent>
        </Card>
        <Card className="gsap-kpi col-span-2 md:col-span-1">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Net Earnings</p>
            <p className="text-2xl font-bold tabular-nums mt-1 text-emerald-700">{formatInr(totals.net)}</p>
          </CardContent>
        </Card>
      </div>

      <Card className="gsap-reveal">
        <CardHeader>
          <CardTitle>Net Earnings by Marketplace &amp; Category</CardTitle>
          <CardDescription>
            {records.some((r) => r.isDemo)
              ? "DEMO sandbox performance sample — never used to calibrate live production scores."
              : "Live verified affiliate performance reports."}
          </CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          {chartData.length === 0 ? (
            <p className="text-xs text-slate-500">
              No live affiliate performance reports uploaded yet. Connect Flipkart Orders API or import CSV payout reports.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="netEarnings" name="Net Earnings (₹)" fill="#059669" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card className="gsap-reveal">
        <CardHeader>
          <CardTitle>Live Score Calibration Multipliers</CardTitle>
          <CardDescription>
            Bounded [0.85x – 1.15x] adjustments derived exclusively from non-demo verified affiliate records.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {calibrationSamples.map((row) => (
            <div key={row.marketplace} className="rounded-lg border border-slate-200 p-3 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold uppercase text-slate-900">{row.marketplace}</span>
                <Badge variant="default" className="tabular-nums">
                  {row.multiplier.toFixed(3)}x
                </Badge>
              </div>
              <p className="text-slate-600">{row.reason}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
