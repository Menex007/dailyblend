import { DashboardShell, loadDashboardWorkspace } from "@/components/layout/dashboard-shell-loader";
import { ProductExplorer } from "@/components/radar/product-explorer";

export const dynamic = "force-dynamic";

export default async function RisingProductsPage() {
  const snapshot = await loadDashboardWorkspace();

  return (
    <DashboardShell snapshot={snapshot}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Rising Products</h1>
          <p className="text-sm text-slate-500">
            Products exhibiting positive snapshot-over-snapshot trend acceleration and rising popularity momentum.
          </p>
        </div>

        <ProductExplorer
          products={snapshot.products}
          title="Fastest Rising Momentum"
          defaultMinScore={0}
          defaultSort="fastest_rising"
        />
      </div>
    </DashboardShell>
  );
}
