import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProductExplorer } from "@/components/radar/product-explorer";
import { buildDemoProducts } from "@/lib/demo/seed-data";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

describe("ProductExplorer Responsive & High-Potential Filtering", () => {
  it("renders high-potential products with visible DEMO badges when demo items are passed", () => {
    const demoProducts = buildDemoProducts();
    render(
      <ProductExplorer
        products={demoProducts}
        title="High-Potential Product Radar (Score 70+)"
        defaultMinScore={70}
      />,
    );

    expect(screen.getByText("High-Potential Product Radar (Score 70+)")).toBeInTheDocument();
    expect(screen.getAllByText("DEMO").length).toBeGreaterThan(0);
    // Out-of-stock Excluded demo item must NOT appear under default 70+ filter
    expect(
      screen.queryByText(/Rechargeable Lint Remover Fabric Shaver/i),
    ).not.toBeInTheDocument();
  });
});
