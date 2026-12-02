import { parseMarketplaceCsv } from "./csv-parser";
import type {
  AdapterConnectionCheckSchema,
  AdapterFetchResult,
  AdapterOfferItem,
  AdapterPerformanceRow,
  AdapterRequirementStatus,
  CsvImportParseResult,
  MarketplaceAdapter,
} from "./types";
import type { z } from "zod";

export class MyntraAdapter implements MarketplaceAdapter {
  readonly slug = "myntra" as const;
  readonly displayName = "Myntra";

  getRequirementsStatus(): AdapterRequirementStatus {
    const glamClanId = process.env.MYNTRA_GLAM_CLAN_ID?.trim();
    return {
      marketplace: "myntra",
      displayName: "Myntra",
      status: "csv_only",
      authMode: glamClanId ? "affiliate_tag" : "csv_manual",
      supportsApi: false,
      supportsCsv: true,
      missingRequirements: [
        "Myntra Ultimate Glam Clan operates inside the Myntra mobile app (affiliate unlocked after 3 approved UGC posts); no public catalog API exists.",
        ...(glamClanId
          ? []
          : ["Optional: MYNTRA_GLAM_CLAN_ID to auto-tag Myntra product links with Ultimate Glam Clan parameters"]),
      ],
      setupGuidance:
        "Generate tracked product/collection links inside the Myntra app (Ultimate Glam Clan) or approved partner networks, then import catalog rows via CSV or Manual Product Entry.",
    };
  }

  async checkConnection(): Promise<z.infer<typeof AdapterConnectionCheckSchema>> {
    return {
      status: "csv_only",
      ok: true,
      message: "Myntra adapter active in authorised CSV/Manual mode (Ultimate Glam Clan is app-based).",
      checkedAt: new Date().toISOString(),
    };
  }

  async fetchCatalog(): Promise<AdapterFetchResult> {
    return {
      ok: false,
      products: [],
      status: "csv_only",
      message: "Myntra has no unrestricted public catalog API. Import permitted CSV files or manual entries.",
      attempts: 0,
    };
  }

  async searchProducts(): Promise<AdapterFetchResult> {
    return {
      ok: false,
      products: [],
      status: "csv_only",
      message: "Automated Myntra search is disabled; use Myntra Ultimate Glam Clan CSV/Manual import.",
      attempts: 0,
    };
  }

  async fetchOffers(): Promise<{ ok: boolean; offers: AdapterOfferItem[]; message: string }> {
    return {
      ok: false,
      offers: [],
      message: "Myntra campaign offers are viewed inside the Myntra Ultimate Glam Clan app portal.",
    };
  }

  async fetchPerformanceReport(): Promise<{
    ok: boolean;
    rows: AdapterPerformanceRow[];
    message: string;
  }> {
    return {
      ok: false,
      rows: [],
      message: "Import Myntra Ultimate Glam Clan payout/performance metrics manually or via CSV.",
    };
  }

  parseCsvImport(csvText: string): CsvImportParseResult {
    return parseMarketplaceCsv(
      csvText,
      "myntra",
      "Myntra Ultimate Glam Clan / Authorised CSV",
      (url) => this.buildAffiliateLink(url),
    );
  }

  buildAffiliateLink(productUrl: string, tagOverride?: string): string | null {
    const clanId = tagOverride ?? process.env.MYNTRA_GLAM_CLAN_ID?.trim();
    if (!clanId) return null;
    try {
      const url = new URL(productUrl);
      url.searchParams.set("utm_source", "ugc_affiliate");
      url.searchParams.set("affiliateId", clanId);
      return url.toString();
    } catch {
      return null;
    }
  }
}
