"use client";

import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ProductRecord } from "@/lib/types/domain";

export function OverviewCharts({ products }: { products: ProductRecord[] }) {
  const marketplaceData = (["flipkart", "meesho", "myntra", "ebay"] as const).map((mp) => ({
    marketplace:
      mp === "flipkart"
        ? "Flipkart"
        : mp === "meesho"
          ? "Meesho"
          : mp === "myntra"
            ? "Myntra"
            : "eBay",
    total: products.filter((p) => p.marketplace === mp).length,
    highPotential: products.filter((p) => p.marketplace === mp && p.score.overallScore >= 70).length,
  }));

  const categoryCounts = new Map<string, number>();
  for (const product of products) {
    categoryCounts.set(product.category, (categoryCounts.get(product.category) ?? 0) + 1);
  }
  const categoryData = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 7);

  // Build trend index across up to 4 snapshot slots
  const slotLabels = ["T-3", "T-2", "T-1", "Latest"];
  const trendData = slotLabels.map((label, idx) => {
    const taraScores: number[] = [];
    const dailyScores: number[] = [];
    for (const p of products) {
      const history = p.trendHistory;
      if (history.length === 0) continue;
      const point = history[Math.min(idx, history.length - 1)];
      if (!point) continue;
      if (p.channel === "tara_trends") taraScores.push(point.overallScore);
      if (p.channel === "daily_blendd") dailyScores.push(point.overallScore);
    }
    const avg = (arr: number[]) =>
      arr.length > 0 ? Math.round((arr.reduce((s, v) => s + v, 0) / arr.length) * 10) / 10 : 0;
    return {
      snapshot: label,
      taraTrends: avg(taraScores),
      dailyBlendd: avg(dailyScores),
    };
  });

  if (products.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Distribution & Trend Analytics</CardTitle>
          <CardDescription>
            Charts populate automatically once authorised marketplace data or CSV files are imported.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 gsap-reveal">
      <Card>
        <CardHeader>
          <CardTitle>Marketplace Distribution</CardTitle>
          <CardDescription>Tracked vs high-potential (70+) by source</CardDescription>
        </CardHeader>
        <CardContent className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={marketplaceData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="marketplace" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="total" name="Total Tracked" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="highPotential" name="High Potential (70+)" fill="#0f172a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Category Distribution</CardTitle>
          <CardDescription>Top discovered verticals across channels</CardDescription>
        </CardHeader>
        <CardContent className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryData} layout="vertical" margin={{ left: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
              <YAxis type="category" dataKey="category" width={115} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" name="Products" fill="#059669" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Channel Average Trend Score</CardTitle>
          <CardDescription>Tara Trends vs Daily Blendd momentum trajectory</CardDescription>
        </CardHeader>
        <CardContent className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="snapshot" tick={{ fontSize: 12 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="taraTrends"
                name="Tara Trends"
                stroke="#e11d48"
                fill="#ffe4e6"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="dailyBlendd"
                name="Daily Blendd"
                stroke="#059669"
                fill="#d1fae5"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
