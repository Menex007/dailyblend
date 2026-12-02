import { NextResponse, type NextRequest } from "next/server";
import { verifyCronRequest } from "@/lib/auth/cron";
import { syncFlipkartLiveFeed } from "@/lib/data/workspace-store";

export async function POST(request: NextRequest) {
  const auth = verifyCronRequest(request.headers.get("authorization"));
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.reason ?? "Unauthorized" }, { status: 401 });
  }

  const category = request.nextUrl.searchParams.get("category") ?? undefined;
  const result = await syncFlipkartLiveFeed(category);

  return NextResponse.json({
    ok: true,
    job: "ingest-feeds",
    flipkart: result,
    meesho: { status: "csv_only", message: "Awaiting CSV/Manual upload (no public REST API)." },
    myntra: { status: "csv_only", message: "Awaiting CSV/Manual upload (app-only Glam Clan)." },
    executedAt: new Date().toISOString(),
  });
}
