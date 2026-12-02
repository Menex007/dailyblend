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

export class MeeshoAdapter implements MarketplaceAdapter {
  readonly slug = "meesho" as const;
  readonly displayName = "Meesho";

  getRequirementsStatus(): AdapterRequirementStatus {
    const creatorTag = process.env.MEESHO_CREATOR_TAG?.trim();
    return {
      marketplace: "meesho",
      displayName: "Meesho",
      status: "csv_only",
      authMode: creatorTag ? "affiliate_tag" : "csv_manual",
      supportsApi: false,
      supportsCsv: true,
      missingRequirements: [
        "Meesho does not provide a public REST product discovery API for creators/affiliates.",
        "Authorised ingestion uses CSV exports from Meesho Supplier Panel / Creator Club or manual product entry.",
        ...(creatorTag ? [] : ["Optional: MEESHO_CREATOR_TAG if tracking creator attribution links"]),
      ],
      setupGuidance:
        "Use Meesho Creator Club (affiliate.meesho.com) or Meesho Supplier Panel Product Recommendations to shortlist items, then import via CSV or the Manual Product Importer. Login automation and anti-bot bypassing are strictly disabled.",
    };
  }

  async checkConnection(): Promise<z.infer<typeof AdapterConnectionCheckSchema>> {
    return {
      status: "csv_only",
      ok: true,
      message: "Meesho adapter active in authorised CSV/Manual mode (no public REST API exists).",
      checkedAt: new Date().toISOString(),
    };
  }

  async fetchCatalog(): Promise<AdapterFetchResult> {
    return {
      ok: false,
      products: [],
      status: "csv_only",
      message:
        "Meesho does not expose a public product feed API. Import authorised Meesho CSV files or add creator-shortlisted URLs manually.",
      attempts: 0,
    };
  }

  async searchProducts(): Promise<AdapterFetchResult> {
    return {
      ok: false,
      products: [],
      status: "csv_only",
      message: "Automated Meesho search is disabled; use Meesho Creator Club discovery and CSV/Manual import.",
      attempts: 0,
    };
  }

  async fetchOffers(): Promise<{ ok: boolean; offers: AdapterOfferItem[]; message: string }> {
    return {
      ok: false,
      offers: [],
      message: "Meesho offers are managed inside Meesho Creator Club / Supplier Panel.",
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
      message: "Upload Meesho Creator Club / Supplier Orders CSV exports in Analytics to calibrate scores.",
    };
  }

  parseCsvImport(csvText: string): CsvImportParseResult {
    return parseMarketplaceCsv(
      csvText,
      "meesho",
      "Meesho Creator Club / Supplier Panel CSV",
      (url) => this.buildAffiliateLink(url),
    );
  }

  buildAffiliateLink(productUrl: string, tagOverride?: string): string | null {
    const tag = tagOverride ?? process.env.MEESHO_CREATOR_TAG?.trim();
    if (!tag) return null;
    try {
      const url = new URL(productUrl);
      url.searchParams.set("utm_source", "meesho_creator_club");
      url.searchParams.set("utm_medium", tag);
      return url.toString();
    } catch {
      return null;
    }
  }
}
