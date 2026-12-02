import { ArrowDownRight, ArrowRight, ArrowUpRight, HelpCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type {
  Availability,
  ChannelSlug,
  MarketplaceSlug,
  RankingBand,
  TrendDirection,
} from "@/lib/types/domain";

export function RankingBandBadge({ band, score }: { band: RankingBand; score: number }) {
  const variant =
    band === "Priority A"
      ? "priorityA"
      : band === "Priority B"
        ? "priorityB"
        : band === "Watchlist"
          ? "watchlist"
          : "excluded";
  return (
    <Badge variant={variant} className="tabular-nums font-semibold">
      {score.toFixed(1)} · {band}
    </Badge>
  );
}

export function ChannelBadge({ channel }: { channel: ChannelSlug | null }) {
  if (channel === "tara_trends") return <Badge variant="tara">Tara Trends</Badge>;
  if (channel === "daily_blendd") return <Badge variant="daily">Daily Blendd</Badge>;
  return <Badge variant="warning">Needs Channel Review</Badge>;
}

export function MarketplaceBadge({ marketplace }: { marketplace: MarketplaceSlug }) {
  const label =
    marketplace === "flipkart"
      ? "Flipkart"
      : marketplace === "meesho"
        ? "Meesho"
        : marketplace === "myntra"
          ? "Myntra"
          : "eBay";
  return <Badge variant="default">{label}</Badge>;
}

export function TrendIndicator({
  direction,
  delta,
}: {
  direction: TrendDirection;
  delta: number;
}) {
  if (direction === "rising") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 tabular-nums">
        <ArrowUpRight className="h-3.5 w-3.5" />
        Rising {delta > 0 ? `+${delta.toFixed(1)}` : ""}
      </span>
    );
  }
  if (direction === "falling") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600 tabular-nums">
        <ArrowDownRight className="h-3.5 w-3.5" />
        Falling {delta < 0 ? delta.toFixed(1) : ""}
      </span>
    );
  }
  if (direction === "steady") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 tabular-nums">
        <ArrowRight className="h-3.5 w-3.5" />
        Steady
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs text-slate-400">
      <HelpCircle className="h-3.5 w-3.5" />
      Insufficient data
    </span>
  );
}

export function AvailabilityBadge({ availability }: { availability: Availability }) {
  if (availability === "in_stock") return <Badge variant="success">In Stock</Badge>;
  if (availability === "low_stock") return <Badge variant="warning">Low Stock</Badge>;
  if (availability === "out_of_stock") return <Badge variant="danger">Out of Stock</Badge>;
  return <Badge variant="default">Unknown</Badge>;
}
