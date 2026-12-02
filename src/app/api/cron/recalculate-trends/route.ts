import { NextResponse, type NextRequest } from "next/server";
import { verifyCronRequest } from "@/lib/auth/cron";
import { acquireCronJobLock, releaseCronJobLock } from "@/lib/auth/job-lock";
import { recalculateWorkspaceTrends } from "@/lib/data/workspace-store";

export async function POST(request: NextRequest) {
  const auth = verifyCronRequest(request.headers.get("authorization"));
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.reason ?? "Unauthorized" }, { status: 401 });
  }

  const lock = acquireCronJobLock("recalculate-trends");
  if (!lock.acquired) {
    return NextResponse.json(
      { ok: false, job: "recalculate-trends", status: "skipped_overlap", activeExecutionId: lock.activeExecutionId },
      { status: 409 },
    );
  }

  const startedAt = new Date().toISOString();
  try {
    const summary = await recalculateWorkspaceTrends();
    return NextResponse.json({
      ok: true,
      job: "recalculate-trends",
      executionId: lock.executionId,
      startedAt,
      completedAt: new Date().toISOString(),
      ...summary,
    });
  } finally {
    releaseCronJobLock("recalculate-trends", lock.executionId);
  }
}
