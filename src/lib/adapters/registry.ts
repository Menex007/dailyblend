import type { MarketplaceSlug } from "@/lib/types/domain";
import { EbayBrowseAdapter } from "./ebay-browse";
import { FlipkartAdapter } from "./flipkart";
import { MeeshoAdapter } from "./meesho";
import { MyntraAdapter } from "./myntra";
import type { AdapterRequirementStatus, MarketplaceAdapter } from "./types";

const ADAPTERS: Record<MarketplaceSlug, MarketplaceAdapter> = {
  flipkart: new FlipkartAdapter(),
  meesho: new MeeshoAdapter(),
  myntra: new MyntraAdapter(),
  ebay: new EbayBrowseAdapter(),
};

export function getMarketplaceAdapter(slug: MarketplaceSlug): MarketplaceAdapter {
  return ADAPTERS[slug];
}

export function getAllMarketplaceAdapters(): MarketplaceAdapter[] {
  return [ADAPTERS.flipkart, ADAPTERS.meesho, ADAPTERS.myntra, ADAPTERS.ebay];
}

export function getAllRequirementsStatus(): AdapterRequirementStatus[] {
  return getAllMarketplaceAdapters().map((adapter) => adapter.getRequirementsStatus());
}
