import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { archiveProductById } from "@/lib/data/workspace-store";
import { getAuthenticatedOperator } from "@/lib/supabase/server";

const PatchProductSchema = z.object({
  isArchived: z.boolean(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await getAuthenticatedOperator();
  if (auth.configured && !auth.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const body: unknown = await request.json().catch(() => null);
  const parsed = PatchProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid product patch payload" }, { status: 400 });
  }

  if (parsed.data.isArchived) {
    await archiveProductById(id);
  }

  return NextResponse.json({ ok: true, id, isArchived: parsed.data.isArchived });
}
