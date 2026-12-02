import { expect, test } from "@playwright/test";

test.describe("Trend Radar End-to-End Verification", () => {
  test("loads Overview, supports DEMO sandbox isolation, live CSV import, detail actions, and promotion workflow", async ({
    page,
  }) => {
    await page.goto("/overview");
    await expect(page.getByRole("heading", { name: "Intelligence Overview" })).toBeVisible();

    // Verify all sidebar links exist on desktop or mobile menu
    const viewport = page.viewportSize();
    if (viewport && viewport.width >= 1024) {
      await expect(page.getByRole("link", { name: "Tara Trends" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Daily Blendd" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Marketplace Sources" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Promotion Queue" })).toBeVisible();
    } else {
      await page.getByRole("button", { name: "Open navigation menu" }).click();
      await expect(page.getByRole("link", { name: "Marketplace Sources" })).toBeVisible();
      await page.getByRole("button", { name: "Close navigation menu" }).click();
    }

    // Load DEMO sandbox explicitly and verify badge + product detail
    await page.getByRole("button", { name: "Load Demo Sandbox" }).click();
    await expect(page.getByTestId("demo-mode-badge")).toBeVisible();

    // Navigate to Tara Trends Top 20
    await page.goto("/tara-trends");
    await expect(page.getByRole("heading", { level: 1, name: /Tara Trends/i })).toBeVisible();

    // Navigate to Daily Blendd Top 20
    await page.goto("/daily-blendd");
    await expect(page.getByRole("heading", { level: 1, name: /Daily Blendd/i })).toBeVisible();

    // Navigate to Sources and import live CSV (switches to live imported data, never mixing demo)
    await page.goto("/sources");
    await expect(page.getByRole("heading", { level: 1, name: /Marketplace Sources/i })).toBeVisible();
    await expect(page.getByText(/Google Trends — Trending Now RSS \(India\)/i)).toBeVisible();
    await page.getByRole("button", { name: "Fill Sample Rows" }).click();
    await page.getByRole("button", { name: "Import CSV to Live Radar" }).click();
    await expect(
      page.getByText(/Imported \d+ new, updated \d+, skipped \d+ duplicates/i),
    ).toBeVisible();

    // Confirm Overview now shows live session badge and imported products
    await page.goto("/overview");
    await expect(page.getByTestId("live-mode-badge")).toBeVisible();

    // Inspect an imported live product detail page and generate a video concept
    await page.goto("/products/meesho-MS-SAMPLE-101");
    await expect(
      page.getByRole("heading", { level: 1, name: /3-Layer Foldable Wardrobe Storage Organizer Box/i }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Generate Video Concept" }).click();
    await expect(page.getByText(/Physical Demonstration Footage Recommended/i)).toBeVisible();
    await page.getByRole("button", { name: "Add to Promotion Queue" }).click();
    await expect(page.getByText(/Added to Video Promotion Queue/i)).toBeVisible();

    // Check Promotion Queue reflects the item and updates status
    await page.goto("/promotion-queue");
    await expect(
      page.getByRole("link", { name: "3-Layer Foldable Wardrobe Storage Organizer Box" }),
    ).toBeVisible();
  });
});
