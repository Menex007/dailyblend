import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return "Unavailable";
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatNumberCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "Unavailable";
  }
  return new Intl.NumberFormat("en-IN", {
    notation: value >= 1000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatRelativeHours(isoTimestamp: string | null | undefined): string {
  if (!isoTimestamp) return "Never";
  const parsed = Date.parse(isoTimestamp);
  if (Number.isNaN(parsed)) return "Unknown";
  const diffMs = Date.now() - parsed;
  const diffMins = Math.max(0, Math.floor(diffMs / 60_000));
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export function isFreshWithinHours(isoTimestamp: string | null | undefined, slaHours = 6): boolean {
  if (!isoTimestamp) return false;
  const parsed = Date.parse(isoTimestamp);
  if (Number.isNaN(parsed)) return false;
  return Date.now() - parsed <= slaHours * 3_600_000;
}

export function canonicalizeProductUrl(rawUrl: string): string {
  try {
    const url = new URL(rawUrl.trim());
    // Strip ephemeral affiliate/tracking params for deduplication only
    const trackingParams = ["affid", "affExtParam1", "affExtParam2", "utm_source", "utm_medium", "utm_campaign", "cmpid"];
    for (const param of trackingParams) {
      url.searchParams.delete(param);
    }
    url.hash = "";
    return url.toString();
  } catch {
    return rawUrl.trim();
  }
}
