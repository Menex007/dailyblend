import type { ChannelSlug } from "@/lib/types/domain";

export interface ChannelClassificationResult {
  channel: ChannelSlug | null;
  matchedCategoryLabel: string;
  needsReview: boolean;
  confidence: number;
  rationale: string;
}

interface TaxonomyRule {
  channel: ChannelSlug;
  label: string;
  strongKeywords: string[];
  supportingKeywords: string[];
  excludedKeywords: string[];
}

const TAXONOMY_RULES: TaxonomyRule[] = [
  // Daily Blendd rules checked carefully for organizer/cleaner disambiguation
  {
    channel: "daily_blendd",
    label: "Storage & Organisation",
    strongKeywords: [
      "organizer",
      "organiser",
      "storage box",
      "storage bag",
      "wardrobe organizer",
      "shoe rack",
      "makeup organizer",
      "cosmetic organizer",
      "spice rack",
      "shelf",
      "container set",
      "airtight jar",
      "foldable basket",
      "underbed storage",
      "caddy",
    ],
    supportingKeywords: ["rack", "holder", "container", "jar", "hanger", "hooks", "drawer", "tray"],
    excludedKeywords: ["handbag", "sling bag", "tote bag", "clutch", "wallet"],
  },
  {
    channel: "daily_blendd",
    label: "Kitchen Essentials",
    strongKeywords: [
      "chopper",
      "oil dispenser",
      "vegetable cutter",
      "air fryer",
      "cookware",
      "nonstick pan",
      "tiffin",
      "lunch box",
      "silicone spatula",
      "milk frother",
      "coffee frother",
      "garlic press",
      "sink strainer",
      "dish drying mat",
      "kettle",
      "mini blender",
      "juicer",
      "kitchen scale",
    ],
    supportingKeywords: ["kitchen", "cooking", "utensil", "peeler", "grater", "flask", "thermos", "bottle"],
    excludedKeywords: ["kurti", "saree", "dress", "earrings"],
  },
  {
    channel: "daily_blendd",
    label: "Cleaning Products",
    strongKeywords: [
      "spin mop",
      "floor mop",
      "cleaning brush",
      "electric scrubber",
      "lint remover",
      "fabric shaver",
      "microfiber cloth",
      "window wiper",
      "glass cleaner",
      "sink brush",
      "gap cleaning brush",
      "vacuum cleaner",
      "descaler",
      "stain remover",
    ],
    supportingKeywords: ["mop", "broom", "scrubber", "cleaner", "dustpan", "wiper", "detergent"],
    excludedKeywords: ["face wash", "cleanser", "makeup remover", "shampoo"],
  },
  {
    channel: "daily_blendd",
    label: "Useful Gadgets & Small Appliances",
    strongKeywords: [
      "mini bag sealer",
      "motion sensor light",
      "usb rechargeable lamp",
      "extension board",
      "garment steamer",
      "handheld steamer",
      "mini iron",
      "humidifier",
      "electric kettle",
      "egg boiler",
      "hand blender",
      "digital weighing scale",
      "smart plug",
    ],
    supportingKeywords: ["gadget", "appliance", "rechargeable", "portable", "led light", "sensor", "timer"],
    excludedKeywords: ["watch strap", "earbuds case", "fashion watch"],
  },
  {
    channel: "daily_blendd",
    label: "Personal Care & Home Improvement",
    strongKeywords: [
      "hair dryer",
      "hair straightener",
      "beard trimmer",
      "massage gun",
      "electric toothbrush",
      "door stopper",
      "door seal strip",
      "anti vibration pad",
      "tap aerator",
      "faucet extender",
      "shower head",
      "home improvement",
      "daily necessities",
    ],
    supportingKeywords: ["household", "utility", "bathroom", "adhesive", "waterproof tape", "trimmer"],
    excludedKeywords: ["lipstick", "kajal", "foundation", "necklace", "jhumka"],
  },
  // Tara Trends rules
  {
    channel: "tara_trends",
    label: "Ethnic Wear",
    strongKeywords: [
      "kurti",
      "kurta set",
      "anarkali",
      "saree",
      "lehenga",
      "salwar suit",
      "sharara",
      "dupatta",
      "chikankari",
      "ethnic wear",
      "nehru jacket",
      "sherwani",
    ],
    supportingKeywords: ["kurta", "ethnic", "festive wear", "embroidered", "banarasi", "georgette"],
    excludedKeywords: ["storage bag", "saree cover", "hanger", "ironing"],
  },
  {
    channel: "tara_trends",
    label: "Western Wear & Clothing",
    strongKeywords: [
      "co-ord set",
      "bodycon dress",
      "maxi dress",
      "midi dress",
      "oversized t-shirt",
      "cargo pants",
      "wide leg jeans",
      "blazer",
      "crop top",
      "formal shirt",
      "denim jacket",
      "western wear",
      "women's fashion",
      "men's fashion",
    ],
    supportingKeywords: ["dress", "jeans", "trousers", "shirt", "t-shirt", "hoodie", "skirt", "top", "apparel", "clothing"],
    excludedKeywords: ["lint remover", "fabric shaver", "garment steamer", "detergent", "wardrobe organizer"],
  },
  {
    channel: "tara_trends",
    label: "Footwear & Bags",
    strongKeywords: [
      "block heels",
      "platform heels",
      "chunky sneakers",
      "running shoes",
      "kolhapuri",
      "juttis",
      "tote bag",
      "sling bag",
      "crossbody bag",
      "clutch bag",
      "leather wallet",
      "laptop backpack",
    ],
    supportingKeywords: ["heels", "sneakers", "sandals", "loafers", "flats", "boots", "handbag", "backpack", "footwear", "bags"],
    excludedKeywords: ["shoe rack", "shoe cleaner", "shoe brush", "storage bag", "trash bag", "laundry bag"],
  },
  {
    channel: "tara_trends",
    label: "Jewellery, Accessories & Beauty",
    strongKeywords: [
      "jhumka",
      "oxidised earrings",
      "choker necklace",
      "kundan set",
      "bangles set",
      "matte lipstick",
      "lip tint",
      "niacinamide serum",
      "vitamin c serum",
      "sunscreen gel",
      "eyeliner",
      "perfume",
      "sunglasses",
      "analog watch",
    ],
    supportingKeywords: ["earrings", "necklace", "bracelet", "ring", "jewellery", "jewelry", "lipstick", "makeup", "skincare", "beauty", "accessories"],
    excludedKeywords: ["makeup organizer", "cosmetic organizer", "jewellery box", "jewelry organizer", "mirror light"],
  },
];

function containsPhrase(haystack: string, needle: string): boolean {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
  return pattern.test(haystack);
}

export function classifyProductChannel(input: {
  name: string;
  category: string;
  subcategory?: string | null;
}): ChannelClassificationResult {
  const combined = `${input.name} ${input.category} ${input.subcategory ?? ""}`.toLowerCase();

  let taraScore = 0;
  let dailyScore = 0;
  let bestTaraLabel = "Fashion & Lifestyle";
  let bestDailyLabel = "Home & Utility";
  let bestTaraRuleScore = 0;
  let bestDailyRuleScore = 0;

  for (const rule of TAXONOMY_RULES) {
    const hasExcluded = rule.excludedKeywords.some((kw) => containsPhrase(combined, kw));
    if (hasExcluded) continue;

    let ruleScore = 0;
    for (const kw of rule.strongKeywords) {
      if (containsPhrase(combined, kw)) ruleScore += 4;
    }
    for (const kw of rule.supportingKeywords) {
      if (containsPhrase(combined, kw)) ruleScore += 1.5;
    }

    if (ruleScore > 0) {
      if (rule.channel === "tara_trends") {
        taraScore += ruleScore;
        if (ruleScore > bestTaraRuleScore) {
          bestTaraRuleScore = ruleScore;
          bestTaraLabel = rule.label;
        }
      } else {
        dailyScore += ruleScore;
        if (ruleScore > bestDailyRuleScore) {
          bestDailyRuleScore = ruleScore;
          bestDailyLabel = rule.label;
        }
      }
    }
  }

  if (taraScore === 0 && dailyScore === 0) {
    return {
      channel: null,
      matchedCategoryLabel: input.category || "Uncategorized",
      needsReview: true,
      confidence: 0,
      rationale: "No strong Tara Trends or Daily Blendd taxonomy match found; flagged for operator review.",
    };
  }

  const diff = Math.abs(taraScore - dailyScore);
  const total = taraScore + dailyScore;
  const confidence = Math.min(100, Math.round((Math.max(taraScore, dailyScore) / Math.max(total, 1)) * 100));

  if (diff < 1.5) {
    return {
      channel: taraScore >= dailyScore ? "tara_trends" : "daily_blendd",
      matchedCategoryLabel: taraScore >= dailyScore ? bestTaraLabel : bestDailyLabel,
      needsReview: true,
      confidence,
      rationale: `Ambiguous cross-channel signals (Tara=${taraScore.toFixed(1)}, Daily=${dailyScore.toFixed(1)}); assigned tentatively and flagged for review.`,
    };
  }

  if (taraScore > dailyScore) {
    return {
      channel: "tara_trends",
      matchedCategoryLabel: bestTaraLabel,
      needsReview: false,
      confidence,
      rationale: `Routed to Tara Trends (${bestTaraLabel}) with score ${taraScore.toFixed(1)} vs ${dailyScore.toFixed(1)}.`,
    };
  }

  return {
    channel: "daily_blendd",
    matchedCategoryLabel: bestDailyLabel,
    needsReview: false,
    confidence,
    rationale: `Routed to Daily Blendd (${bestDailyLabel}) with score ${dailyScore.toFixed(1)} vs ${taraScore.toFixed(1)}.`,
  };
}
