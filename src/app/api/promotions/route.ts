import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { addOrUpdatePromotionItem, updatePromotionStatus } from "@/lib/data/workspace-store";
import { getAuthenticatedOperator } from "@/lib/supabase/server";
import { PromotionStatusSchema } from "@/lib/types/domain";

const CreatePromotionSchema = z.object({
  productId: z.string().min(1),
  status: PromotionStatusSchema.optional(),
  includeDemo: z.boolean().optional(),
});

const PatchPromotionSchema = z.object({
  promotionId: z.string().min(1),
  status: PromotionStatusSchema,
});

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (auth.configured && !auth.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = CreatePromotionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const item = await addOrUpdatePromotionItem(parsed.data);
  if (!item) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, item });
}

export async function PATCH(request: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (auth.configured && !auth.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = PatchPromotionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid promotion status payload" }, { status: 400 });
  }

  const updated = await updatePromotionStatus(parsed.data.promotionId, parsed.data.status);
  if (!updated) {
    return NextResponse.json({ error: "Promotion queue item not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, item: updated });
}
