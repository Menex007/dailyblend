import { z } from "zod";
import {
  AvailabilitySchema,
  ConnectionStatusSchema,
  MarketplaceSlugSchema,
  type Availability,
  type ConnectionStatus,
  type MarketplaceSlug,
} from "@/lib/types/domain";

export const NormalizedCatalogProductSchema = z.object({
  externalProductId: z.string().min(1),
  marketplace: MarketplaceSlugSchema,
  name: z.string().min(2).max(400),
  category: z.string().min(1).max(200),
  subcategory: z.string().max(200).nullable().optional(),
  imageUrl: z.string().url().nullable().optional(),
  productUrl: z.string().url(),
  currentPrice: z.number().nonnegative().nullable().optional(),
  previousPrice: z.number().nonnegative().nullable().optional(),
  mrp: z.number().nonnegative().nullable().optional(),
  discountPercentage: z.number().min(0).max(100).nullable().optional(),
  rating: z.number().min(0).max(5).nullable().optional(),
  reviewCount: z.number().int().nonnegative().nullable().optional(),
  availability: AvailabilitySchema.default("unknown"),
  variants: z
    .array(
      z.object({
        externalVariantId: z.string().min(1),
        title: z.string().min(1),
        price: z.number().nonnegative().nullable().optional(),
        availability: AvailabilitySchema.default("unknown"),
        attributes: z.record(z.string(), z.string()).default({}),
      }),
    )
    .default([]),
  affiliateLink: z.string().url().nullable().optional(),
  affiliateCommissionRate: z.number().min(0).max(100).nullable().optional(),
  commissionVerified: z.boolean().default(false),
  verifiedOrderCount: z.number().int().nonnegative().nullable().optional(),
  verifiedOrderEvidence: z.string().max(500).nullable().optional(),
  sourceAttribution: z.string().min(1).max(300),
  rawPayload: z.record(z.string(), z.unknown()).default({}),
});

export type NormalizedCatalogProduct = z.infer<typeof NormalizedCatalogProductSchema>;

export interface AdapterRequirementStatus {
  marketplace: MarketplaceSlug;
  displayName: string;
  status: ConnectionStatus;
  authMode: "api_key" | "csv_manual" | "affiliate_tag";
  supportsApi: boolean;
  supportsCsv: boolean;
  missingRequirements: string[];
  setupGuidance: string;
}

export interface AdapterOfferItem {
  title: string;
  description: string;
  category: string;
  url: string;
  startTime: string | null;
  endTime: string | null;
}

export interface AdapterPerformanceRow {
  externalProductId: string | null;
  periodStart: string;
  periodEnd: string;
  clicks: number;
  orders: number;
  cancellations: number;
  grossCommissionInr: number;
  netEarningsInr: number;
  sourceReport: string;
}

export interface CsvImportParseResult {
  validProducts: NormalizedCatalogProduct[];
  errors: Array<{ row: number; reason: string }>;
  totalRows: number;
}

export interface AdapterFetchResult {
  ok: boolean;
  products: NormalizedCatalogProduct[];
  status: ConnectionStatus;
  message: string;
  attempts: number;
}

export const AdapterConnectionCheckSchema = z.object({
  status: ConnectionStatusSchema,
  ok: z.boolean(),
  message: z.string(),
  checkedAt: z.string(),
});

export interface MarketplaceAdapter {
  readonly slug: MarketplaceSlug;
  readonly displayName: string;
  getRequirementsStatus(): AdapterRequirementStatus;
  checkConnection(): Promise<z.infer<typeof AdapterConnectionCheckSchema>>;
  fetchCatalog(options?: { category?: string; limit?: number }): Promise<AdapterFetchResult>;
  searchProducts(query: string, limit?: number): Promise<AdapterFetchResult>;
  fetchOffers(): Promise<{ ok: boolean; offers: AdapterOfferItem[]; message: string }>;
  fetchPerformanceReport(startDate: string, endDate: string): Promise<{
    ok: boolean;
    rows: AdapterPerformanceRow[];
    message: string;
  }>;
  parseCsvImport(csvText: string): CsvImportParseResult;
  buildAffiliateLink(productUrl: string, tagOverride?: string): string | null;
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  options: { maxAttempts?: number; baseDelayMs?: number } = {},
): Promise<{ result: T; attempts: number }> {
  const maxAttempts = options.maxAttempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 300;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const result = await operation();
      return { result, attempts: attempt };
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts) {
        const waitMs = baseDelayMs * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }
  }

  throw lastError;
}

export function normalizeAvailability(rawValue: string | undefined | null): Availability {
  if (!rawValue) return "unknown";
  const text = rawValue.trim().toLowerCase();
  if (["in_stock", "instock", "in stock", "available", "true", "yes", "1"].includes(text)) {
    return "in_stock";
  }
  if (["low_stock", "low stock", "few left", "limited"].includes(text)) {
    return "low_stock";
  }
  if (["out_of_stock", "out of stock", "oos", "unavailable", "false", "no", "0"].includes(text)) {
    return "out_of_stock";
  }
  return "unknown";
}
