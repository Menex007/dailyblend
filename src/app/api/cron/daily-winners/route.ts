import { NextResponse, type NextRequest } from "next/server";
import { verifyCronRequest } from "@/lib/auth/cron";
import { acquireDistributedCronLock, releaseDistributedCronLock } from "@/lib/auth/job-lock";
import { getWorkspaceSnapshot } from "@/lib/data/workspace-store";

export async function POST(request: NextRequest) {
  const auth = verifyCronRequest(request.headers.get("authorization"));
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.reason ?? "Unauthorized" }, { status: 401 });
  }

  const lock = await acquireDistributedCronLock("daily-winners");
  if (!lock.acquired) {
    return NextResponse.json(
      { ok: false, job: "daily-winners", status: "skipped_overlap", activeExecutionId: lock.activeExecutionId },
      { status: 409 },
    );
  }

  const startedAt = new Date().toISOString();
  try {
    const snapshot = await getWorkspaceSnapshot({ includeDemo: false, useServiceRole: true });
    const liveProducts = snapshot.products.filter((p) => !p.isArchived && !p.isDemo);

    const topTara = liveProducts
      .filter((p) => p.channel === "tara_trends" && p.score.overallScore >= 70)
      .sort((a, b) => b.score.overallScore - a.score.overallScore)
      .slice(0, 5)
      .map((p) => ({ id: p.id, name: p.name, score: p.score.overallScore }));

    const topDaily = liveProducts
      .filter((p) => p.channel === "daily_blendd" && p.score.overallScore >= 70)
      .sort((a, b) => b.score.overallScore - a.score.overallScore)
      .slice(0, 5)
      .map((p) => ({ id: p.id, name: p.name, score: p.score.overallScore }));

    return NextResponse.json({
      ok: true,
      job: "daily-winners",
      executionId: lock.executionId,
      startedAt,
      completedAt: new Date().toISOString(),
      taraTrendsWinners: topTara,
      dailyBlenddWinners: topDaily,
    });
  } finally {
    await releaseDistributedCronLock("daily-winners", lock.executionId);
  }
}
