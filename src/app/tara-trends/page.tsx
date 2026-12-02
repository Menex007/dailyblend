import { Sparkles } from "lucide-react";
import { DashboardShell, loadDashboardWorkspace } from "@/components/layout/dashboard-shell-loader";
import { ProductExplorer } from "@/components/radar/product-explorer";

export const dynamic = "force-dynamic";

export default async function TaraTrendsPage() {
  const snapshot = await loadDashboardWorkspace();

  return (
    <DashboardShell snapshot={snapshot}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-rose-600" />
            Tara Trends — Top 20 Fashion &amp; Lifestyle Radar
          </h1>
          <p className="text-sm text-slate-500">
            Independent ranking engine for women&apos;s &amp; men&apos;s fashion, ethnic &amp; western wear, footwear, bags, jewellery, accessories &amp; beauty.
          </p>
        </div>

        <ProductExplorer
          products={snapshot.products}
          title="Tara Trends Top 20 Leaderboard"
          subtitle="Automatically isolated from home/kitchen utility items."
          fixedChannel="tara_trends"
          defaultMinScore={55}
          defaultSort="highest_potential"
          maxRows={20}
        />
      </div>
    </DashboardShell>
  );
}
