import { DashboardShell, loadDashboardWorkspace } from "@/components/layout/dashboard-shell-loader";
import { ProductExplorer } from "@/components/radar/product-explorer";

export const dynamic = "force-dynamic";

export default async function NewDiscoveriesPage() {
  const snapshot = await loadDashboardWorkspace();

  return (
    <DashboardShell snapshot={snapshot}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            New Discoveries &amp; Review Queue
          </h1>
          <p className="text-sm text-slate-500">
            Recently discovered products sorted newest-first, plus items with low data confidence or ambiguous channel routing.
          </p>
        </div>

        <ProductExplorer
          products={snapshot.products}
          title="Most Recently Discovered"
          defaultMinScore={0}
          defaultSort="most_recently_discovered"
        />

        <ProductExplorer
          products={snapshot.products}
          title="Products Needing Channel or Data Review"
          subtitle="Items with ambiguous channel classification or confidence below 65%."
          defaultMinScore={0}
          defaultSort="most_recently_discovered"
          onlyNeedsReview
        />
      </div>
    </DashboardShell>
  );
}
