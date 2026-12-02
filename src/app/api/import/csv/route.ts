import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getMarketplaceAdapter } from "@/lib/adapters/registry";
import { ingestNormalizedProducts } from "@/lib/data/workspace-store";
import { getAuthenticatedOperator } from "@/lib/supabase/server";
import { MarketplaceSlugSchema } from "@/lib/types/domain";

const CsvImportRequestSchema = z.object({
  marketplace: MarketplaceSlugSchema,
  csvText: z.string().min(10).max(2_000_000),
});

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (auth.configured && !auth.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = CsvImportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid CSV import payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const adapter = getMarketplaceAdapter(parsed.data.marketplace);
  const csvResult = adapter.parseCsvImport(parsed.data.csvText);

  if (csvResult.validProducts.length === 0) {
    return NextResponse.json(
      {
        error: "No valid products found in CSV.",
        rowErrors: csvResult.errors,
        totalRows: csvResult.totalRows,
      },
      { status: 400 },
    );
  }

  const ingestion = await ingestNormalizedProducts({
    marketplace: parsed.data.marketplace,
    incoming: csvResult.validProducts,
    triggeredBy: "csv_upload",
    jobType: "csv_import",
  });

  return NextResponse.json({
    ok: true,
    marketplace: parsed.data.marketplace,
    totalRows: csvResult.totalRows,
    validCount: csvResult.validProducts.length,
    rowErrors: csvResult.errors,
    ingestion,
  });
}
