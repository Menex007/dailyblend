import { DashboardShell, loadDashboardWorkspace } from "@/components/layout/dashboard-shell-loader";
import { OverviewClient } from "@/components/radar/overview-client";

export const dynamic = "force-dynamic";

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string }>;
}) {
  const params = await searchParams;
  const snapshot = await loadDashboardWorkspace({
    includeDemo: params.demo === "1" ? true : undefined,
  });

  return (
    <DashboardShell snapshot={snapshot}>
      <OverviewClient
        products={snapshot.products}
        health={snapshot.marketplaceHealth}
        trendSignals={snapshot.trendSignals}
        mode={snapshot.mode}
        referenceNowMs={snapshot.generatedAtMs}
      />
    </DashboardShell>
  );
}
