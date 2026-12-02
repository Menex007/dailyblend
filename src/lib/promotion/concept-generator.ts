import type { ChannelSlug, MarketplaceSlug } from "@/lib/types/domain";
import { formatInr } from "@/lib/utils";

export interface VideoConceptDraft {
  videoConcept: string;
  videoHook: string;
  videoStructure: string[];
  productBenefits: string[];
  captionDraft: string;
  hashtags: string[];
  callToAction: string;
  needsPhysicalDemo: boolean;
  complianceNotes: string;
}

const PHYSICAL_DEMO_KEYWORDS = [
  "chopper",
  "mop",
  "scrubber",
  "cleaner",
  "dispenser",
  "organizer",
  "organiser",
  "sealer",
  "frother",
  "steamer",
  "trimmer",
  "dryer",
  "straightener",
  "kettle",
  "air fryer",
  "sensor",
  "lamp",
  "kurti",
  "saree",
  "dress",
  "heels",
  "lipstick",
  "serum",
];

export function requiresPhysicalDemonstration(name: string, category: string, channel: ChannelSlug): boolean {
  if (channel === "daily_blendd") return true;
  const text = `${name} ${category}`.toLowerCase();
  return PHYSICAL_DEMO_KEYWORDS.some((kw) => text.includes(kw));
}

export function generateVideoConceptDraft(input: {
  name: string;
  category: string;
  channel: ChannelSlug;
  marketplace: MarketplaceSlug;
  currentPrice: number | null;
  discountPercentage: number | null;
  rating: number | null;
}): VideoConceptDraft {
  const needsPhysicalDemo = requiresPhysicalDemonstration(input.name, input.category, input.channel);
  const priceText = input.currentPrice ? formatInr(input.currentPrice) : "current listing price";
  const marketplaceName =
    input.marketplace === "flipkart"
      ? "Flipkart"
      : input.marketplace === "meesho"
        ? "Meesho"
        : "Myntra";

  const isTara = input.channel === "tara_trends";
  const discountSnippet =
    input.discountPercentage && input.discountPercentage >= 15
      ? ` currently ${Math.round(input.discountPercentage)}% off`
      : "";

  const videoHook = isTara
    ? `Found this ${input.category.toLowerCase()} pick on ${marketplaceName} around ${priceText}${discountSnippet} — let's check the fit, fabric/finish details, and styling options.`
    : `Tired of cluttered spaces or slow prep? Here is how this ${input.category.toLowerCase()} tool on ${marketplaceName} (${priceText}) is designed to solve an everyday bottleneck.`;

  const videoConcept = isTara
    ? `Clean 25–35s lookbook & detail breakdown for ${input.name}, comparing styling versatility, price-to-finish value, and key specifications.`
    : `Problem-solution 25–35s utility walkthrough for ${input.name}: show the everyday pain point first, demonstrate real setup/usage, and highlight key practical specs.`;

  const videoStructure = isTara
    ? [
        "0–3s Hook: Close-up silhouette/detail reveal + price & marketplace callout on screen.",
        "4–15s Styling & Details: Show drape/texture/color accuracy in natural daylight + 2 quick outfit/pairing ideas.",
        "16–25s Honest Assessment: Note fabric feel, sizing/fit guidance, and verified listing rating.",
        "26–30s CTA: Point viewers to the disclosed affiliate link / pinned comment.",
      ]
    : [
        "0–3s Hook: Show the everyday household/kitchen problem clearly in frame.",
        "4–16s Practical Demonstration: Unbox/test actual functionality in real-time speed (no exaggerated claims).",
        "17–25s Practical Pros & Caveats: Call out build quality, dimensions, care notes, and price value.",
        "26–30s CTA: Direct viewers to the disclosed affiliate link in bio/pinned comment.",
      ];

  const productBenefits = [
    `Accessible price point at ${priceText}${discountSnippet}`,
    input.rating !== null
      ? `Listed rating of ${input.rating.toFixed(1)}★ on ${marketplaceName}`
      : `Listed on ${marketplaceName} (verify customer reviews before filming)`,
    isTara
      ? "Easy to pair across festive, casual, or capsule wardrobe looks"
      : "Addresses a repeat daily-use utility or organisation workflow",
  ];

  const hashtags = isTara
    ? [
        "#TaraTrends",
        `#${marketplaceName}Finds`,
        "#IndianFashionFinds",
        "#BudgetStyleIndia",
        "#AffiliateDisclosure",
      ]
    : [
        "#DailyBlendd",
        `#${marketplaceName}HomeFinds`,
        "#HomeUtilityIndia",
        "#KitchenOrganisation",
        "#AffiliateDisclosure",
      ];

  const callToAction = `Link is tagged/pinned (affiliate link). Verify latest price & stock on ${marketplaceName} before ordering.`;

  const captionDraft = `${input.name} — Spotted on ${marketplaceName} at ${priceText}${discountSnippet}.\n\nKey notes:\n• ${productBenefits.join("\n• ")}\n\n${callToAction}\n\n${hashtags.join(" ")}`;

  const complianceNotes = needsPhysicalDemo
    ? "Physical product footage recommended before publishing. Marketplace & ASCI rules: Do NOT present an untested product as personally used or reviewed, always disclose affiliate links (#ad / #affiliate), and never claim guaranteed viral reach."
    : "Ensure affiliate disclosure is clearly visible (#ad / #affiliate). Only state verified product attributes; never claim personal hands-on testing unless personally verified.";

  return {
    videoConcept,
    videoHook,
    videoStructure,
    productBenefits,
    captionDraft,
    hashtags,
    callToAction,
    needsPhysicalDemo,
    complianceNotes,
  };
}
