import { z } from "zod";
import { parseMarketplaceCsv } from "./csv-parser";
import {
  normalizeAvailability,
  withRetry,
  type AdapterConnectionCheckSchema,
  type AdapterFetchResult,
  type AdapterOfferItem,
  type AdapterPerformanceRow,
  type AdapterRequirementStatus,
  type CsvImportParseResult,
  type MarketplaceAdapter,
  type NormalizedCatalogProduct,
} from "./types";

const FlipkartBaseItemSchema = z.object({
  productBaseInfoV1: z.object({
    productId: z.string(),
    title: z.string(),
    categoryPath: z.string().optional(),
    productUrl: z.string().url(),
    imageUrls: z.record(z.string(), z.string()).optional(),
    maximumRetailPrice: z.object({ amount: z.number() }).optional(),
    flipkartSellingPrice: z.object({ amount: z.number() }).optional(),
    flipkartSpecialPrice: z.object({ amount: z.number() }).optional(),
    discountPercentage: z.number().optional(),
    inStock: z.boolean().optional(),
    attributes: z
      .object({
        color: z.string().optional(),
        size: z.string().optional(),
      })
      .optional(),
  }),
});

const FlipkartSearchResponseSchema = z.object({
  products: z.array(FlipkartBaseItemSchema).optional(),
});

const FlipkartDirectorySchema = z.object({
  apiGroups: z
    .object({
      affiliate: z
        .object({
          apiListings: z.record(
            z.string(),
            z.object({
              availableVariants: z
                .record(
                  z.string(),
                  z.object({
                    get: z.string().url(),
                    deltaGet: z.string().url().optional(),
                  }),
                )
                .optional(),
            }),
          ),
        })
        .optional(),
    })
    .optional(),
});

function getFlipkartCredentials(): { affiliateId: string; affiliateToken: string } | null {
  if (typeof window !== "undefined") return null;
  const affiliateId = process.env.FLIPKART_AFFILIATE_ID?.trim();
  const affiliateToken = process.env.FLIPKART_AFFILIATE_TOKEN?.trim();
  if (!affiliateId || !affiliateToken) return null;
  return { affiliateId, affiliateToken };
}

function mapFlipkartItem(
  rawItem: z.infer<typeof FlipkartBaseItemSchema>,
  affiliateId: string | null,
): NormalizedCatalogProduct {
  const info = rawItem.productBaseInfoV1;
  const currentPrice = info.flipkartSpecialPrice?.amount ?? info.flipkartSellingPrice?.amount ?? null;
  const mrp = info.maximumRetailPrice?.amount ?? null;
  const imageUrl =
    info.imageUrls?.["400x400"] ??
    info.imageUrls?.["800x800"] ??
    Object.values(info.imageUrls ?? {})[0] ??
    null;

  const categories = (info.categoryPath ?? "Uncategorized").split(">").map((s) => s.trim());
  const category = categories[0] || "Uncategorized";
  const subcategory = categories[1] || null;

  return {
    externalProductId: info.productId,
    marketplace: "flipkart",
    name: info.title,
    category,
    subcategory,
    imageUrl,
    productUrl: info.productUrl,
    currentPrice,
    previousPrice: null,
    mrp,
    discountPercentage: info.discountPercentage ?? null,
    rating: null,
    reviewCount: null,
    availability: info.inStock === true ? "in_stock" : info.inStock === false ? "out_of_stock" : "unknown",
    variants: info.attributes?.size || info.attributes?.color
      ? [
          {
            externalVariantId: `${info.productId}-default`,
            title: [info.attributes.color, info.attributes.size].filter(Boolean).join(" / "),
            price: currentPrice,
            availability: normalizeAvailability(info.inStock ? "in_stock" : "out_of_stock"),
            attributes: {
              ...(info.attributes.color ? { color: info.attributes.color } : {}),
              ...(info.attributes.size ? { size: info.attributes.size } : {}),
            },
          },
        ]
      : [],
    affiliateLink: buildFlipkartAffiliateUrl(info.productUrl, affiliateId),
    affiliateCommissionRate: null,
    commissionVerified: false,
    verifiedOrderCount: null,
    verifiedOrderEvidence: null,
    sourceAttribution: "Flipkart Affiliate API (official)",
    rawPayload: rawItem as unknown as Record<string, unknown>,
  };
}

export function buildFlipkartAffiliateUrl(productUrl: string, affiliateId?: string | null): string | null {
  const tag = affiliateId ?? getFlipkartCredentials()?.affiliateId;
  if (!tag) return null;
  try {
    const parsed = new URL(productUrl);
    parsed.searchParams.set("affid", tag);
    return parsed.toString();
  } catch {
    return null;
  }
}

export class FlipkartAdapter implements MarketplaceAdapter {
  readonly slug = "flipkart" as const;
  readonly displayName = "Flipkart";

  getRequirementsStatus(): AdapterRequirementStatus {
    const creds = getFlipkartCredentials();
    if (creds) {
      return {
        marketplace: "flipkart",
        displayName: "Flipkart",
        status: "connected",
        authMode: "api_key",
        supportsApi: true,
        supportsCsv: true,
        missingRequirements: [],
        setupGuidance:
          "Flipkart Affiliate API credentials configured server-side. Category feeds, search, DOTD offers, and orders reports are enabled.",
      };
    }

    return {
      marketplace: "flipkart",
      displayName: "Flipkart",
      status: "unconfigured",
      authMode: "csv_manual",
      supportsApi: true,
      supportsCsv: true,
      missingRequirements: [
        "FLIPKART_AFFILIATE_ID (Fk-Affiliate-Id header)",
        "FLIPKART_AFFILIATE_TOKEN (Fk-Affiliate-Token header)",
        "Approved Flipkart Affiliate account (Note: direct public registration is currently paused in India; legacy accounts or partner networks like EarnKaro/Cuelinks are required)",
      ],
      setupGuidance:
        "Add FLIPKART_AFFILIATE_ID and FLIPKART_AFFILIATE_TOKEN in server environment variables to enable live API sync. Until approved credentials are available, upload Flipkart product CSVs or add items manually.",
    };
  }

  private async requestJson(url: string): Promise<unknown> {
    const creds = getFlipkartCredentials();
    if (!creds) {
      throw new Error("Missing FLIPKART_AFFILIATE_ID or FLIPKART_AFFILIATE_TOKEN.");
    }

    const response = await fetch(url, {
      headers: {
        "Fk-Affiliate-Id": creds.affiliateId,
        "Fk-Affiliate-Token": creds.affiliateToken,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (response.status === 429) {
      throw new Error("Flipkart Affiliate API rate limit exceeded (HTTP 429).");
    }
    if (!response.ok) {
      throw new Error(`Flipkart API returned HTTP ${response.status}`);
    }

    return response.json();
  }

  async checkConnection(): Promise<z.infer<typeof AdapterConnectionCheckSchema>> {
    const creds = getFlipkartCredentials();
    const checkedAt = new Date().toISOString();
    if (!creds) {
      return {
        status: "unconfigured",
        ok: false,
        message: "FLIPKART_AFFILIATE_ID and FLIPKART_AFFILIATE_TOKEN are not set; running in CSV/Manual mode.",
        checkedAt,
      };
    }

    try {
      await withRetry(() =>
        this.requestJson(`https://affiliate-api.flipkart.net/affiliate/api/${creds.affiliateId}.json`),
      );
      return {
        status: "connected",
        ok: true,
        message: "Flipkart Affiliate API directory reachable and authenticated.",
        checkedAt,
      };
    } catch (err) {
      return {
        status: "error",
        ok: false,
        message: err instanceof Error ? err.message : "Flipkart connection check failed.",
        checkedAt,
      };
    }
  }

  async fetchCatalog(options?: { category?: string; limit?: number }): Promise<AdapterFetchResult> {
    const creds = getFlipkartCredentials();
    if (!creds) {
      return {
        ok: false,
        products: [],
        status: "unconfigured",
        message: "Flipkart API credentials missing. Use CSV or manual import.",
        attempts: 0,
      };
    }

    try {
      const { result: directoryJson, attempts } = await withRetry(() =>
        this.requestJson(`https://affiliate-api.flipkart.net/affiliate/api/${creds.affiliateId}.json`),
      );

      const dirParsed = FlipkartDirectorySchema.safeParse(directoryJson);
      if (!dirParsed.success) {
        return {
          ok: false,
          products: [],
          status: "degraded",
          message: "Unexpected Flipkart directory payload format.",
          attempts,
        };
      }

      const listings = dirParsed.data.apiGroups?.affiliate?.apiListings ?? {};
      const selectedEntries = Object.entries(listings).filter(([cat]) =>
        options?.category ? cat.toLowerCase().includes(options.category.toLowerCase()) : true,
      );

      const firstEntry = selectedEntries[0];
      const feedUrl =
        firstEntry?.[1]?.availableVariants?.["v1.1.0"]?.get ??
        Object.values(firstEntry?.[1]?.availableVariants ?? {})[0]?.get;

      if (!feedUrl) {
        return {
          ok: true,
          products: [],
          status: "connected",
          message: "No matching Flipkart category feed URL found.",
          attempts,
        };
      }

      const { result: feedJson } = await withRetry(() => this.requestJson(feedUrl));
      const feedParsed = FlipkartSearchResponseSchema.safeParse(feedJson);
      const limit = options?.limit ?? 50;
      const products = (feedParsed.success ? feedParsed.data.products ?? [] : [])
        .slice(0, limit)
        .map((item) => mapFlipkartItem(item, creds.affiliateId));

      return {
        ok: true,
        products,
        status: "connected",
        message: `Fetched ${products.length} products from Flipkart category feed.`,
        attempts,
      };
    } catch (error) {
      return {
        ok: false,
        products: [],
        status: "error",
        message: error instanceof Error ? error.message : "Flipkart catalog sync failed.",
        attempts: 3,
      };
    }
  }

  async searchProducts(query: string, limit = 20): Promise<AdapterFetchResult> {
    const creds = getFlipkartCredentials();
    if (!creds) {
      return {
        ok: false,
        products: [],
        status: "unconfigured",
        message: "Flipkart API credentials missing. Cannot run live API keyword search.",
        attempts: 0,
      };
    }

    try {
      const url = `https://affiliate-api.flipkart.net/affiliate/1.0/search.json?query=${encodeURIComponent(query)}&resultCount=${Math.min(limit, 50)}`;
      const { result, attempts } = await withRetry(() => this.requestJson(url));
      const parsed = FlipkartSearchResponseSchema.safeParse(result);
      const products = (parsed.success ? parsed.data.products ?? [] : []).map((item) =>
        mapFlipkartItem(item, creds.affiliateId),
      );

      return {
        ok: true,
        products,
        status: "connected",
        message: `Retrieved ${products.length} search results for "${query}".`,
        attempts,
      };
    } catch (error) {
      return {
        ok: false,
        products: [],
        status: "error",
        message: error instanceof Error ? error.message : "Flipkart search failed.",
        attempts: 3,
      };
    }
  }

  async fetchOffers(): Promise<{ ok: boolean; offers: AdapterOfferItem[]; message: string }> {
    const creds = getFlipkartCredentials();
    if (!creds) {
      return {
        ok: false,
        offers: [],
        message: "Flipkart API credentials missing.",
      };
    }

    try {
      const { result } = await withRetry(() =>
        this.requestJson("https://affiliate-api.flipkart.net/affiliate/offers/v1/dotd/json"),
      );
      const OfferSchema = z.object({
        dotdList: z
          .array(
            z.object({
              title: z.string(),
              description: z.string().optional(),
              category: z.string().optional(),
              url: z.string().url(),
              startTime: z.number().optional(),
              endTime: z.number().optional(),
            }),
          )
          .optional(),
      });
      const parsed = OfferSchema.safeParse(result);
      const offers: AdapterOfferItem[] = (parsed.success ? parsed.data.dotdList ?? [] : []).map((item) => ({
        title: item.title,
        description: item.description ?? "",
        category: item.category ?? "General",
        url: item.url,
        startTime: item.startTime ? new Date(item.startTime).toISOString() : null,
        endTime: item.endTime ? new Date(item.endTime).toISOString() : null,
      }));

      return {
        ok: true,
        offers,
        message: `Retrieved ${offers.length} Deals of the Day offers.`,
      };
    } catch (error) {
      return {
        ok: false,
        offers: [],
        message: error instanceof Error ? error.message : "Failed to fetch Flipkart offers.",
      };
    }
  }

  async fetchPerformanceReport(startDate: string, endDate: string): Promise<{
    ok: boolean;
    rows: AdapterPerformanceRow[];
    message: string;
  }> {
    const creds = getFlipkartCredentials();
    if (!creds) {
      return {
        ok: false,
        rows: [],
        message: "Flipkart API credentials missing. Upload affiliate performance CSV instead.",
      };
    }

    try {
      const url = `https://affiliate-api.flipkart.net/affiliate/report/orders/detail/json?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}&status=approved&offset=0`;
      const { result } = await withRetry(() => this.requestJson(url));
      const ReportSchema = z.object({
        orderList: z
          .array(
            z.object({
              productId: z.string().optional(),
              status: z.string().optional(),
              tentativeCommission: z.object({ amount: z.number() }).optional(),
            }),
          )
          .optional(),
      });

      const parsed = ReportSchema.safeParse(result);
      const grouped = new Map<string, AdapterPerformanceRow>();
      for (const order of parsed.success ? parsed.data.orderList ?? [] : []) {
        const key = order.productId ?? "unknown";
        const existing = grouped.get(key) ?? {
          externalProductId: order.productId ?? null,
          periodStart: startDate,
          periodEnd: endDate,
          clicks: 0,
          orders: 0,
          cancellations: 0,
          grossCommissionInr: 0,
          netEarningsInr: 0,
          sourceReport: "Flipkart Affiliate Orders Report API",
        };
        const isCancelled = order.status?.toLowerCase() === "cancelled";
        existing.orders += 1;
        if (isCancelled) {
          existing.cancellations += 1;
        } else {
          const commission = order.tentativeCommission?.amount ?? 0;
          existing.grossCommissionInr += commission;
          existing.netEarningsInr += commission;
        }
        grouped.set(key, existing);
      }

      return {
        ok: true,
        rows: Array.from(grouped.values()),
        message: `Parsed ${grouped.size} product report rows from Flipkart Orders API.`,
      };
    } catch (error) {
      return {
        ok: false,
        rows: [],
        message: error instanceof Error ? error.message : "Failed to fetch Flipkart performance report.",
      };
    }
  }

  parseCsvImport(csvText: string): CsvImportParseResult {
    return parseMarketplaceCsv(
      csvText,
      "flipkart",
      "Flipkart CSV / Authorised Export",
      (url) => this.buildAffiliateLink(url),
    );
  }

  buildAffiliateLink(productUrl: string, tagOverride?: string): string | null {
    return buildFlipkartAffiliateUrl(productUrl, tagOverride);
  }
}
