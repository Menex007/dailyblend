import { z } from "zod";
import { isSafeHttpsExternalUrl, sanitizeCsvText } from "@/lib/security/sanitize";
import { parseMarketplaceCsv } from "./csv-parser";
import {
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

const EbaySearchSchema = z.object({
  itemSummaries: z
    .array(
      z.object({
        itemId: z.string(),
        title: z.string(),
        itemWebUrl: z.string().url(),
        image: z.object({ imageUrl: z.string().url() }).optional(),
        price: z.object({ value: z.string(), currency: z.string() }).optional(),
        categories: z.array(z.object({ categoryName: z.string() })).optional(),
      }),
    )
    .optional(),
});

interface CachedEbayToken {
  accessToken: string;
  expiresAtMs: number;
}

let cachedToken: CachedEbayToken | null = null;

function getEbayCredentials(): { clientId: string; clientSecret: string; marketplaceId: string } | null {
  if (typeof window !== "undefined") return null;
  const clientId = process.env.EBAY_CLIENT_ID?.trim();
  const clientSecret = process.env.EBAY_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return {
    clientId,
    clientSecret,
    marketplaceId: process.env.EBAY_MARKETPLACE_ID?.trim() || "EBAY_IN",
  };
}

async function getEbayAccessToken(): Promise<string> {
  const creds = getEbayCredentials();
  if (!creds) throw new Error("Missing EBAY_CLIENT_ID or EBAY_CLIENT_SECRET.");

  if (cachedToken && Date.now() < cachedToken.expiresAtMs - 60_000) {
    return cachedToken.accessToken;
  }

  const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64");
  const res = await fetch("https://api.ebay.com/identity/v1/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope",
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`eBay OAuth returned HTTP ${res.status}`);
  }

  const payload = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!payload.access_token) {
    throw new Error("eBay OAuth response missing access_token.");
  }

  cachedToken = {
    accessToken: payload.access_token,
    expiresAtMs: Date.now() + (payload.expires_in ?? 7200) * 1000,
  };
  return payload.access_token;
}

export class EbayBrowseAdapter implements MarketplaceAdapter {
  readonly slug = "ebay" as const;
  readonly displayName = "eBay Browse API";

  getRequirementsStatus(): AdapterRequirementStatus {
    const creds = getEbayCredentials();
    if (creds) {
      return {
        marketplace: "ebay",
        displayName: "eBay Browse API",
        status: "connected",
        authMode: "api_key",
        supportsApi: true,
        supportsCsv: true,
        missingRequirements: [],
        setupGuidance:
          "eBay Browse API configured (active listings only). Commercial production usage requires approved eBay Partner / EPN status and Application Growth Check beyond sandbox.",
      };
    }

    return {
      marketplace: "ebay",
      displayName: "eBay Browse API",
      status: "unconfigured",
      authMode: "api_key",
      supportsApi: true,
      supportsCsv: true,
      missingRequirements: [
        "EBAY_CLIENT_ID & EBAY_CLIENT_SECRET (from developer.ebay.com)",
        "Approved eBay Partner / EPN commercial eligibility & Application Growth Check for production Buy APIs",
      ],
      setupGuidance:
        "Register at developer.ebay.com and complete eBay Partner / Application Growth Check approval before activating commercial production Buy API calls (5,000/day default is gated).",
    };
  }

  async checkConnection(): Promise<z.infer<typeof AdapterConnectionCheckSchema>> {
    const checkedAt = new Date().toISOString();
    const creds = getEbayCredentials();
    if (!creds) {
      return {
        status: "unconfigured",
        ok: false,
        message: "EBAY_CLIENT_ID / EBAY_CLIENT_SECRET not configured.",
        checkedAt,
      };
    }

    try {
      await withRetry(() => getEbayAccessToken());
      return {
        status: "connected",
        ok: true,
        message: "eBay OAuth2 Browse API authenticated cleanly.",
        checkedAt,
      };
    } catch (error) {
      return {
        status: "error",
        ok: false,
        message: error instanceof Error ? error.message : "eBay authentication failed.",
        checkedAt,
      };
    }
  }

  async fetchCatalog(options?: { category?: string; limit?: number }): Promise<AdapterFetchResult> {
    const query = options?.category?.trim() || "kitchen organizer";
    return this.searchProducts(query, options?.limit ?? 15);
  }

  async searchProducts(query: string, limit = 15): Promise<AdapterFetchResult> {
    const creds = getEbayCredentials();
    if (!creds) {
      return {
        ok: false,
        products: [],
        status: "unconfigured",
        message: "eBay API keys missing; live search disabled.",
        attempts: 0,
      };
    }

    try {
      const { result, attempts } = await withRetry(async () => {
        const token = await getEbayAccessToken();
        const url = `https://api.ebay.com/buy/browse/v1/item_summary/search?q=${encodeURIComponent(query)}&limit=${Math.min(limit, 50)}`;
        const res = await fetch(url, {
          headers: {
            Authorization: `Bearer ${token}`,
            "X-EBAY-C-MARKETPLACE-ID": creds.marketplaceId,
            Accept: "application/json",
          },
          signal: AbortSignal.timeout(8000),
          cache: "no-store",
        });

        if (res.status === 429) {
          throw new Error("eBay Browse API rate limit exceeded (HTTP 429).");
        }
        if (!res.ok) {
          throw new Error(`eBay Browse API returned HTTP ${res.status}`);
        }
        return res.json();
      });

      const parsed = EbaySearchSchema.safeParse(result);
      const products: NormalizedCatalogProduct[] = (parsed.success ? parsed.data.itemSummaries ?? [] : [])
        .filter((item) => isSafeHttpsExternalUrl(item.itemWebUrl))
        .map((item) => {
          const numericPrice = item.price?.value ? Number(item.price.value) : null;
          const isInr = item.price?.currency === "INR";
          return {
            externalProductId: item.itemId,
            marketplace: "ebay",
            name: sanitizeCsvText(item.title),
            category: sanitizeCsvText(item.categories?.[0]?.categoryName ?? "General"),
            subcategory: null,
            imageUrl: item.image?.imageUrl && isSafeHttpsExternalUrl(item.image.imageUrl) ? item.image.imageUrl : null,
            productUrl: item.itemWebUrl,
            currentPrice: numericPrice !== null && Number.isFinite(numericPrice) && isInr ? numericPrice : null,
            previousPrice: null,
            mrp: null,
            discountPercentage: null,
            rating: null,
            reviewCount: null,
            availability: "in_stock",
            variants: [],
            affiliateLink: null,
            affiliateCommissionRate: null,
            commissionVerified: false,
            verifiedOrderCount: null,
            verifiedOrderEvidence: null,
            sourceAttribution: `eBay Browse API (${creds.marketplaceId} · ${item.price?.currency ?? "N/A"})`,
            rawPayload: item as unknown as Record<string, unknown>,
          };
        });

      return {
        ok: true,
        products,
        status: "connected",
        message: `Fetched ${products.length} active listings from eBay Browse API.`,
        attempts,
      };
    } catch (error) {
      return {
        ok: false,
        products: [],
        status: "error",
        message: error instanceof Error ? error.message : "eBay Browse API request failed.",
        attempts: 3,
      };
    }
  }

  async fetchOffers(): Promise<{ ok: boolean; offers: AdapterOfferItem[]; message: string }> {
    return { ok: false, offers: [], message: "eBay Browse API uses keyword/category search endpoints." };
  }

  async fetchPerformanceReport(): Promise<{
    ok: boolean;
    rows: AdapterPerformanceRow[];
    message: string;
  }> {
    return { ok: false, rows: [], message: "eBay Partner Network reports are imported separately via CSV." };
  }

  parseCsvImport(csvText: string): CsvImportParseResult {
    return parseMarketplaceCsv(csvText, "ebay", "eBay CSV Export", () => null);
  }

  buildAffiliateLink(): string | null {
    return null;
  }
}
