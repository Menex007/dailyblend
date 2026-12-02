import { DashboardShell, loadDashboardWorkspace } from "@/components/layout/dashboard-shell-loader";
import { ProductExplorer } from "@/components/radar/product-explorer";

export const dynamic = "force-dynamic";

export default async function PriceTrackerPage() {
  const snapshot = await loadDashboardWorkspace();

  return (
    <DashboardShell snapshot={snapshot}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Price &amp; Availability Tracker
          </h1>
          <p className="text-sm text-slate-500">
            Spot active discounts, recent price drops vs previous snapshots, and stock status changes before filming.
          </p>
        </div>

        <ProductExplorer
          products={snapshot.products}
          title="Best Price Drop & Discount Opportunities"
          defaultMinScore={0}
          defaultSort="best_price_opportunity"
        />
      </div>
    </DashboardShell>
  );
}
