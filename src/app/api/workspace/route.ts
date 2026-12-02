import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getWorkspaceSnapshot, toggleDemoSandboxMode } from "@/lib/data/workspace-store";
import { getAuthenticatedOperator } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (auth.configured && !auth.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const includeDemo = request.nextUrl.searchParams.get("demo") === "1";
  const snapshot = await getWorkspaceSnapshot({ includeDemo });
  return NextResponse.json(snapshot);
}

const ToggleSchema = z.object({
  demoEnabled: z.boolean(),
});

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (auth.configured && !auth.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json: unknown = await request.json().catch(() => null);
  const parsed = ToggleSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const demoEnabled = await toggleDemoSandboxMode(parsed.data.demoEnabled);
  return NextResponse.json({ ok: true, demoEnabled });
}
