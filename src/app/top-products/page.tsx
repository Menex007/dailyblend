import { DashboardShell, loadDashboardWorkspace } from "@/components/layout/dashboard-shell-loader";
import { ProductExplorer } from "@/components/radar/product-explorer";

export const dynamic = "force-dynamic";

export default async function TopProductsPage() {
  const snapshot = await loadDashboardWorkspace();

  return (
    <DashboardShell snapshot={snapshot}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Top Products (Priority A &amp; B)
          </h1>
          <p className="text-sm text-slate-500">
            Cross-channel high-potential shortlist scoring 70+ on verified demand, pricing, reviews, and video suitability.
          </p>
        </div>

        <ProductExplorer
          products={snapshot.products}
          title="Priority A (85–100) & Priority B (70–84) Leaderboard"
          defaultMinScore={70}
          defaultSort="highest_potential"
        />
      </div>
    </DashboardShell>
  );
}
