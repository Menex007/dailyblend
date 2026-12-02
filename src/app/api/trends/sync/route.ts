import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { syncGoogleTrendsIndia } from "@/lib/data/workspace-store";
import { getAuthenticatedOperator } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (auth.configured && !auth.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const clientKey = auth.user?.id ?? request.headers.get("x-forwarded-for") ?? "local";
  const rate = checkRateLimit(`trends:${clientKey}`, { limit: 15, windowMs: 60_000 });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const result = await syncGoogleTrendsIndia();
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
