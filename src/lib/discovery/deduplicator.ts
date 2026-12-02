import type { NormalizedCatalogProduct } from "@/lib/adapters/types";
import type { ProductRecord } from "@/lib/types/domain";
import { canonicalizeProductUrl } from "@/lib/utils";

export interface DeduplicationResult {
  action: "insert" | "update" | "skip_unchanged";
  matchedProductId: string | null;
  priceChanged: boolean;
  availabilityChanged: boolean;
  reason: string;
}

export function detectProductDuplicate(
  incoming: NormalizedCatalogProduct,
  existingProducts: ProductRecord[],
): DeduplicationResult {
  const incomingCanonical = canonicalizeProductUrl(incoming.productUrl);

  const match = existingProducts.find(
    (item) =>
      (item.marketplace === incoming.marketplace &&
        item.externalProductId.toLowerCase() === incoming.externalProductId.toLowerCase()) ||
      canonicalizeProductUrl(item.canonicalUrl) === incomingCanonical,
  );

  if (!match) {
    return {
      action: "insert",
      matchedProductId: null,
      priceChanged: false,
      availabilityChanged: false,
      reason: "New unique product identifier and canonical URL.",
    };
  }

  const incomingPrice = incoming.currentPrice ?? null;
  const priceChanged = incomingPrice !== null && incomingPrice !== match.currentPrice;
  const availabilityChanged =
    incoming.availability !== "unknown" && incoming.availability !== match.availability;
  const ratingChanged =
    incoming.rating !== undefined && incoming.rating !== null && incoming.rating !== match.rating;
  const reviewChanged =
    incoming.reviewCount !== undefined &&
    incoming.reviewCount !== null &&
    incoming.reviewCount !== match.reviewCount;

  if (!priceChanged && !availabilityChanged && !ratingChanged && !reviewChanged) {
    return {
      action: "skip_unchanged",
      matchedProductId: match.id,
      priceChanged: false,
      availabilityChanged: false,
      reason: "Duplicate detected with no material price, stock, or review delta.",
    };
  }

  return {
    action: "update",
    matchedProductId: match.id,
    priceChanged,
    availabilityChanged,
    reason: priceChanged
      ? `Price changed from ${match.currentPrice ?? "N/A"} to ${incomingPrice}.`
      : "Updated stock or review snapshot.",
  };
}

export function detectStaleProducts(
  products: ProductRecord[],
  staleThresholdHours = 24,
  nowMs = Date.now(),
): ProductRecord[] {
  const maxAgeMs = staleThresholdHours * 3_600_000;
  return products.filter((p) => {
    const updated = Date.parse(p.lastUpdatedAt);
    if (Number.isNaN(updated)) return true;
    return nowMs - updated > maxAgeMs;
  });
}
