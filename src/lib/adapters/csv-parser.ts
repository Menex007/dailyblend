import Papa from "papaparse";
import { isSafeHttpsExternalUrl, sanitizeCsvText } from "@/lib/security/sanitize";
import type { MarketplaceSlug } from "@/lib/types/domain";
import {
  NormalizedCatalogProductSchema,
  normalizeAvailability,
  type CsvImportParseResult,
  type NormalizedCatalogProduct,
} from "./types";

type RawRow = Record<string, string | undefined>;

function pickFirst(row: RawRow, keys: string[]): string | undefined {
  const normalizedEntries = Object.entries(row).map(([k, v]) => [
    k.trim().toLowerCase().replace(/[\s-]+/g, "_"),
    v?.trim(),
  ] as const);

  const map = new Map<string, string | undefined>(normalizedEntries);
  for (const key of keys) {
    const val = map.get(key);
    if (val !== undefined && val !== "") return val;
  }
  return undefined;
}

function parseOptionalNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[₹,\s%]/g, "");
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseOptionalInt(raw: string | undefined): number | null {
  const num = parseOptionalNumber(raw);
  return num === null ? null : Math.round(num);
}

export function parseMarketplaceCsv(
  csvText: string,
  marketplace: MarketplaceSlug,
  defaultAttribution: string,
  buildAffiliateLink: (productUrl: string) => string | null,
): CsvImportParseResult {
  const trimmed = csvText.trim();
  if (!trimmed) {
    return {
      validProducts: [],
      errors: [{ row: 0, reason: "CSV content is empty." }],
      totalRows: 0,
    };
  }

  const parsed = Papa.parse<RawRow>(trimmed, {
    header: true,
    skipEmptyLines: true,
  });

  const validProducts: NormalizedCatalogProduct[] = [];
  const errors: Array<{ row: number; reason: string }> = [];

  for (const parseErr of parsed.errors) {
    errors.push({
      row: (parseErr.row ?? 0) + 1,
      reason: parseErr.message,
    });
  }

  parsed.data.forEach((row, index) => {
    const rowNumber = index + 2; // 1-indexed + header row
    const name = pickFirst(row, ["name", "product_name", "title", "catalog_name", "style_name"]);
    const productUrl = pickFirst(row, ["product_url", "url", "link", "pdp_url", "product_link"]);
    const rawId = pickFirst(row, ["external_product_id", "product_id", "sku", "id", "fsn", "catalog_id", "style_id"]);
    const category = pickFirst(row, ["category", "vertical", "department", "l1_category"]) ?? "Uncategorized";
    const subcategory = pickFirst(row, ["subcategory", "sub_category", "l2_category", "product_type"]) ?? null;
    const imageUrl = pickFirst(row, ["image_url", "image", "thumbnail", "img_url"]) ?? null;

    const currentPrice = parseOptionalNumber(
      pickFirst(row, ["current_price", "price", "selling_price", "offer_price", "discounted_price"]),
    );
    const previousPrice = parseOptionalNumber(
      pickFirst(row, ["previous_price", "old_price", "last_price"]),
    );
    const mrp = parseOptionalNumber(pickFirst(row, ["mrp", "retail_price", "list_price"]));
    let discountPercentage = parseOptionalNumber(
      pickFirst(row, ["discount_percentage", "discount", "discount_pct"]),
    );

    if (discountPercentage === null && mrp && currentPrice && mrp > currentPrice && mrp > 0) {
      discountPercentage = Number((((mrp - currentPrice) / mrp) * 100).toFixed(1));
    }

    const rating = parseOptionalNumber(pickFirst(row, ["rating", "avg_rating", "star_rating"]));
    const reviewCount = parseOptionalInt(pickFirst(row, ["review_count", "reviews", "rating_count", "num_reviews"]));
    const availability = normalizeAvailability(
      pickFirst(row, ["availability", "stock_status", "in_stock", "status"]),
    );
    const rawAffiliate = pickFirst(row, ["affiliate_link", "affiliate_url", "tracking_link", "creator_link"]);
    const commissionRate = parseOptionalNumber(
      pickFirst(row, ["affiliate_commission_rate", "commission_rate", "commission", "commission_pct"]),
    );
    const verifiedOrderCount = parseOptionalInt(
      pickFirst(row, ["verified_order_count", "orders", "verified_orders", "units_sold"]),
    );
    const verifiedOrderEvidence = pickFirst(row, ["verified_order_evidence", "order_evidence", "evidence_note"]) ?? null;

    const derivedId =
      rawId ??
      (productUrl
        ? `url_${Buffer.from(productUrl).toString("base64url").slice(0, 18)}`
        : undefined);

    if (!name || !productUrl || !derivedId) {
      errors.push({
        row: rowNumber,
        reason: "Missing required fields: product name, product URL, or product ID.",
      });
      return;
    }

    if (!isSafeHttpsExternalUrl(productUrl)) {
      errors.push({
        row: rowNumber,
        reason: "Rejected unsafe or non-HTTPS product URL.",
      });
      return;
    }

    const safeAffiliate =
      rawAffiliate && isSafeHttpsExternalUrl(rawAffiliate)
        ? rawAffiliate
        : buildAffiliateLink(productUrl);

    const candidate = {
      externalProductId: sanitizeCsvText(derivedId),
      marketplace,
      name: sanitizeCsvText(name),
      category: sanitizeCsvText(category),
      subcategory: subcategory ? sanitizeCsvText(subcategory) : null,
      imageUrl: imageUrl && isSafeHttpsExternalUrl(imageUrl) ? imageUrl : null,
      productUrl,
      currentPrice,
      previousPrice,
      mrp,
      discountPercentage,
      rating,
      reviewCount,
      availability,
      variants: [],
      affiliateLink: safeAffiliate && isSafeHttpsExternalUrl(safeAffiliate) ? safeAffiliate : null,
      affiliateCommissionRate: commissionRate,
      commissionVerified: commissionRate !== null,
      verifiedOrderCount,
      verifiedOrderEvidence: verifiedOrderEvidence ? sanitizeCsvText(verifiedOrderEvidence) : null,
      sourceAttribution: sanitizeCsvText(
        pickFirst(row, ["source_attribution", "source"]) ?? defaultAttribution,
      ),
      rawPayload: row as Record<string, unknown>,
    };

    const validated = NormalizedCatalogProductSchema.safeParse(candidate);
    if (!validated.success) {
      errors.push({
        row: rowNumber,
        reason: validated.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "),
      });
      return;
    }

    validProducts.push(validated.data);
  });

  return {
    validProducts,
    errors,
    totalRows: parsed.data.length,
  };
}
