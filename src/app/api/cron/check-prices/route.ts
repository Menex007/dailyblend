import { NextResponse, type NextRequest } from "next/server";
import { verifyCronRequest } from "@/lib/auth/cron";
import { getWorkspaceSnapshot, recalculateWorkspaceTrends } from "@/lib/data/workspace-store";

export async function POST(request: NextRequest) {
  const auth = verifyCronRequest(request.headers.get("authorization"));
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.reason ?? "Unauthorized" }, { status: 401 });
  }

  const snapshot = await getWorkspaceSnapshot({ includeDemo: false });
  const recalculated = await recalculateWorkspaceTrends();

  return NextResponse.json({
    ok: true,
    job: "check-prices",
    liveProductsChecked: snapshot.products.length,
    ...recalculated,
    executedAt: new Date().toISOString(),
  });
}
