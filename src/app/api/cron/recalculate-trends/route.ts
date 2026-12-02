import { NextResponse, type NextRequest } from "next/server";
import { verifyCronRequest } from "@/lib/auth/cron";
import { recalculateWorkspaceTrends } from "@/lib/data/workspace-store";

export async function POST(request: NextRequest) {
  const auth = verifyCronRequest(request.headers.get("authorization"));
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.reason ?? "Unauthorized" }, { status: 401 });
  }

  const summary = await recalculateWorkspaceTrends();
  return NextResponse.json({
    ok: true,
    job: "recalculate-trends",
    ...summary,
    executedAt: new Date().toISOString(),
  });
}
