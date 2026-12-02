import { NextResponse, type NextRequest } from "next/server";
import { verifyCronRequest } from "@/lib/auth/cron";
import { acquireDistributedCronLock, releaseDistributedCronLock } from "@/lib/auth/job-lock";
import {
  syncEbayLiveFeed,
  syncFlipkartLiveFeed,
  syncGoogleTrendsIndia,
} from "@/lib/data/workspace-store";

export async function POST(request: NextRequest) {
  const auth = verifyCronRequest(request.headers.get("authorization"));
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.reason ?? "Unauthorized" }, { status: 401 });
  }

  const lock = await acquireDistributedCronLock("ingest-feeds");
  if (!lock.acquired) {
    return NextResponse.json(
      {
        ok: false,
        job: "ingest-feeds",
        status: "skipped_overlap",
        activeExecutionId: lock.activeExecutionId,
      },
      { status: 409 },
    );
  }

  const startedAt = new Date().toISOString();
  const category = request.nextUrl.searchParams.get("category") ?? undefined;
  let status: "succeeded" | "failed" = "succeeded";
  let errSummary: string | undefined;

  try {
    const [googleTrends, flipkart, ebay] = await Promise.all([
      syncGoogleTrendsIndia(),
      syncFlipkartLiveFeed(category),
      syncEbayLiveFeed(category),
    ]);

    return NextResponse.json({
      ok: true,
      job: "ingest-feeds",
      executionId: lock.executionId,
      startedAt,
      completedAt: new Date().toISOString(),
      sources: {
        googleTrendsIndia: {
          ok: googleTrends.ok,
          signalsCount: googleTrends.signals.length,
          message: googleTrends.message,
        },
        flipkart,
        ebay,
        meesho: { status: "csv_only", message: "Awaiting CSV/Manual upload (no public REST API)." },
        myntra: { status: "csv_only", message: "Awaiting CSV/Manual upload (app-only Glam Clan)." },
      },
    });
  } catch (err) {
    status = "failed";
    errSummary = err instanceof Error ? err.message : "Cron ingestion failed";
    throw err;
  } finally {
    await releaseDistributedCronLock("ingest-feeds", lock.executionId, status, errSummary);
  }
}
