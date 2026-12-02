// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyCronRequest } from "@/lib/auth/cron";
import { generateVideoConceptDraft } from "@/lib/promotion/concept-generator";
import { addOrUpdatePromotionItem, updatePromotionStatus } from "@/lib/data/workspace-store";

describe("Security, RLS Migrations, Cron Auth & Promotion Compliance", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("enforces Bearer CRON_SECRET verification with timing-safe checks", () => {
    vi.stubEnv("CRON_SECRET", "super-secret-cron-token-32chars");

    expect(verifyCronRequest(null).authorized).toBe(false);
    expect(verifyCronRequest("Basic abc").authorized).toBe(false);
    expect(verifyCronRequest("Bearer wrong-token").authorized).toBe(false);
    expect(verifyCronRequest("Bearer super-secret-cron-token-32chars").authorized).toBe(true);
  });

  it("enables Row-Level Security on all 18 PostgreSQL tables in migrations", () => {
    const migrationPath = path.resolve(
      process.cwd(),
      "supabase/migrations/0002_rls_and_seed.sql",
    );
    const sql = fs.readFileSync(migrationPath, "utf8");

    const tables = [
      "users",
      "channels",
      "marketplaces",
      "marketplace_connections",
      "product_categories",
      "products",
      "product_variants",
      "product_prices",
      "product_reviews_snapshots",
      "product_trend_snapshots",
      "product_scores",
      "affiliate_links",
      "affiliate_performance",
      "discovery_jobs",
      "sync_logs",
      "promotion_queue",
      "promotion_performance",
      "user_settings",
    ];

    for (const table of tables) {
      expect(sql).toContain(`alter table public.${table} enable row level security;`);
    }
  });

  it("flags physical demo requirements and avoids viral or untested-review claims", () => {
    const draft = generateVideoConceptDraft({
      name: "Electric Mini Vegetable Chopper",
      category: "Kitchen Essentials",
      channel: "daily_blendd",
      marketplace: "flipkart",
      currentPrice: 399,
      discountPercentage: 60,
      rating: 4.4,
    });

    expect(draft.needsPhysicalDemo).toBe(true);
    expect(draft.complianceNotes.toLowerCase()).toContain("do not present an untested product");
    expect(draft.captionDraft.toLowerCase()).not.toContain("guaranteed viral");
  });

  it("maintains promotion queue lifecycle across statuses", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_DEMO_SANDBOX", "true");
    const created = await addOrUpdatePromotionItem({
      productId: "demo-tt-02",
      status: "Shortlisted",
      includeDemo: true,
    });
    expect(created).not.toBeNull();
    expect(created?.status).toBe("Shortlisted");

    const updated = await updatePromotionStatus(created!.id, "Video Created");
    expect(updated?.status).toBe("Video Created");
  });
});
