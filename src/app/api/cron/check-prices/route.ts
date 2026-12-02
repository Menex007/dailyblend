import { NextResponse, type NextRequest } from "next/server";
import { verifyCronRequest } from "@/lib/auth/cron";
import { acquireDistributedCronLock, releaseDistributedCronLock } from "@/lib/auth/job-lock";
import { getWorkspaceSnapshot, recalculateWorkspaceTrends } from "@/lib/data/workspace-store";

export async function POST(request: NextRequest) {
  const auth = verifyCronRequest(request.headers.get("authorization"));
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.reason ?? "Unauthorized" }, { status: 401 });
  }

  const lock = await acquireDistributedCronLock("check-prices");
  if (!lock.acquired) {
    return NextResponse.json(
      { ok: false, job: "check-prices", status: "skipped_overlap", activeExecutionId: lock.activeExecutionId },
      { status: 409 },
    );
  }

  const startedAt = new Date().toISOString();
  try {
    const snapshot = await getWorkspaceSnapshot({ includeDemo: false, useServiceRole: true });
    const recalculated = await recalculateWorkspaceTrends();

    return NextResponse.json({
      ok: true,
      job: "check-prices",
      executionId: lock.executionId,
      startedAt,
      completedAt: new Date().toISOString(),
      liveProductsChecked: snapshot.products.length,
      ...recalculated,
    });
  } finally {
    await releaseDistributedCronLock("check-prices", lock.executionId);
  }
}
