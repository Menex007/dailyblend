import type { AffiliatePerformanceRecord, ChannelSlug, MarketplaceSlug } from "@/lib/types/domain";

export interface CalibrationLookup {
  multiplier: number;
  reason: string;
}

/**
 * Computes a bounded score calibration multiplier [0.85, 1.15] from verified
 * affiliate clicks, orders, cancellations, and realized earnings.
 * Never fabricates data: returns 1.000 when no performance records exist.
 */
export function computeCalibrationMultiplier(
  records: AffiliatePerformanceRecord[],
  target: { marketplace: MarketplaceSlug; channel: ChannelSlug | null; category: string },
): CalibrationLookup {
  const relevant = records.filter(
    (r) =>
      !r.isDemo &&
      r.marketplace === target.marketplace &&
      (target.channel === null || r.channel === target.channel),
  );

  // If no live calibration records exist yet, keep neutral 1.000
  if (relevant.length === 0) {
    return {
      multiplier: 1.0,
      reason: "No verified affiliate conversion history recorded yet (neutral 1.00x).",
    };
  }

  const categoryMatches = relevant.filter(
    (r) => r.category.toLowerCase() === target.category.toLowerCase(),
  );
  const pool = categoryMatches.length > 0 ? categoryMatches : relevant;

  const totals = pool.reduce(
    (acc, row) => ({
      clicks: acc.clicks + row.clicks,
      orders: acc.orders + row.orders,
      cancellations: acc.cancellations + row.cancellations,
      netEarnings: acc.netEarnings + row.netEarningsInr,
    }),
    { clicks: 0, orders: 0, cancellations: 0, netEarnings: 0 },
  );

  if (totals.clicks < 10 && totals.orders < 3) {
    return {
      multiplier: 1.0,
      reason: "Insufficient affiliate volume for statistical calibration (neutral 1.00x).",
    };
  }

  const conversionRate = totals.clicks > 0 ? totals.orders / totals.clicks : 0;
  const cancellationRate = totals.orders > 0 ? totals.cancellations / totals.orders : 0;

  let adjustment = 0;
  if (conversionRate >= 0.05) adjustment += 0.08;
  else if (conversionRate >= 0.025) adjustment += 0.04;
  else if (totals.clicks >= 50 && conversionRate < 0.01) adjustment -= 0.05;

  if (cancellationRate >= 0.3) adjustment -= 0.1;
  else if (cancellationRate >= 0.18) adjustment -= 0.05;

  if (totals.netEarnings > 2000 && cancellationRate < 0.15) {
    adjustment += 0.04;
  }

  const clamped = Number(Math.max(0.85, Math.min(1.15, 1 + adjustment)).toFixed(3));
  return {
    multiplier: clamped,
    reason: `Calibrated from ${totals.orders} orders (${totals.clicks} clicks, ${(cancellationRate * 100).toFixed(0)}% cancellations, ₹${Math.round(totals.netEarnings)} net).`,
  };
}
