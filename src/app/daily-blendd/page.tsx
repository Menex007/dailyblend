import { Layers } from "lucide-react";
import { DashboardShell, loadDashboardWorkspace } from "@/components/layout/dashboard-shell-loader";
import { ProductExplorer } from "@/components/radar/product-explorer";

export const dynamic = "force-dynamic";

export default async function DailyBlenddPage() {
  const snapshot = await loadDashboardWorkspace();

  return (
    <DashboardShell snapshot={snapshot}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Layers className="h-6 w-6 text-emerald-600" />
            Daily Blendd — Top 20 Home &amp; Utility Radar
          </h1>
          <p className="text-sm text-slate-500">
            Independent ranking engine for kitchen essentials, home improvement, cleaning, storage &amp; organisation, useful gadgets, personal care &amp; small appliances.
          </p>
        </div>

        <ProductExplorer
          products={snapshot.products}
          title="Daily Blendd Top 20 Leaderboard"
          subtitle="Automatically isolated from fashion &amp; apparel items."
          fixedChannel="daily_blendd"
          defaultMinScore={55}
          defaultSort="highest_potential"
          maxRows={20}
        />
      </div>
    </DashboardShell>
  );
}
