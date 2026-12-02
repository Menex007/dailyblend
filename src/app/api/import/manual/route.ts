import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getMarketplaceAdapter } from "@/lib/adapters/registry";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { ingestNormalizedProducts } from "@/lib/data/workspace-store";
import { isSafeHttpsExternalUrl, sanitizeCsvText } from "@/lib/security/sanitize";
import { getAuthenticatedOperator } from "@/lib/supabase/server";
import { AvailabilitySchema, MarketplaceSlugSchema } from "@/lib/types/domain";

const ManualImportSchema = z.object({
  marketplace: MarketplaceSlugSchema,
  externalProductId: z.string().min(1).max(120),
  name: z.string().min(2).max(400),
  category: z.string().min(1).max(200),
  subcategory: z.string().max(200).nullable().optional(),
  productUrl: z.string().url(),
  imageUrl: z.string().url().nullable().optional(),
  currentPrice: z.number().nonnegative().nullable().optional(),
  mrp: z.number().nonnegative().nullable().optional(),
  rating: z.number().min(0).max(5).nullable().optional(),
  reviewCount: z.number().int().nonnegative().nullable().optional(),
  availability: AvailabilitySchema.default("in_stock"),
  affiliateLink: z.string().url().nullable().optional(),
  affiliateCommissionRate: z.number().min(0).max(100).nullable().optional(),
  verifiedOrderCount: z.number().int().nonnegative().nullable().optional(),
  verifiedOrderEvidence: z.string().max(400).nullable().optional(),
});

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (auth.configured && !auth.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const clientKey = auth.user?.id ?? request.headers.get("x-forwarded-for") ?? "local";
  const rate = checkRateLimit(`manual-import:${clientKey}`, { limit: 30, windowMs: 60_000 });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = ManualImportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid product input." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  if (!isSafeHttpsExternalUrl(data.productUrl)) {
    return NextResponse.json(
      { error: "Product URL must be a valid public HTTPS URL." },
      { status: 400 },
    );
  }
  if (data.affiliateLink && !isSafeHttpsExternalUrl(data.affiliateLink)) {
    return NextResponse.json(
      { error: "Affiliate link must be a valid public HTTPS URL." },
      { status: 400 },
    );
  }

  const adapter = getMarketplaceAdapter(data.marketplace);
  const discountPercentage =
    data.mrp && data.currentPrice && data.mrp > data.currentPrice
      ? Number((((data.mrp - data.currentPrice) / data.mrp) * 100).toFixed(1))
      : null;

  const builtAffiliate = data.affiliateLink ?? adapter.buildAffiliateLink(data.productUrl);

  const ingestion = await ingestNormalizedProducts({
    marketplace: data.marketplace,
    triggeredBy: "manual",
    jobType: "manual_import",
    incoming: [
      {
        externalProductId: sanitizeCsvText(data.externalProductId),
        marketplace: data.marketplace,
        name: sanitizeCsvText(data.name),
        category: sanitizeCsvText(data.category),
        subcategory: data.subcategory ? sanitizeCsvText(data.subcategory) : null,
        imageUrl: data.imageUrl && isSafeHttpsExternalUrl(data.imageUrl) ? data.imageUrl : null,
        productUrl: data.productUrl,
        currentPrice: data.currentPrice ?? null,
        previousPrice: null,
        mrp: data.mrp ?? null,
        discountPercentage,
        rating: data.rating ?? null,
        reviewCount: data.reviewCount ?? null,
        availability: data.availability,
        variants: [],
        affiliateLink: builtAffiliate && isSafeHttpsExternalUrl(builtAffiliate) ? builtAffiliate : null,
        affiliateCommissionRate: data.affiliateCommissionRate ?? null,
        commissionVerified: data.affiliateCommissionRate !== null && data.affiliateCommissionRate !== undefined,
        verifiedOrderCount: data.verifiedOrderCount ?? null,
        verifiedOrderEvidence: data.verifiedOrderEvidence
          ? sanitizeCsvText(data.verifiedOrderEvidence)
          : null,
        sourceAttribution: `${adapter.displayName} Manual Authorised Entry`,
        rawPayload: {},
      },
    ],
  });

  return NextResponse.json({ ok: true, ingestion });
}
