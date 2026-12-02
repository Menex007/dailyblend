import { DashboardShell, loadDashboardWorkspace } from "@/components/layout/dashboard-shell-loader";
import { SourcesClient } from "@/components/radar/sources-client";

export const dynamic = "force-dynamic";

export default async function SourcesPage() {
  const snapshot = await loadDashboardWorkspace();

  return (
    <DashboardShell snapshot={snapshot}>
      <SourcesClient health={snapshot.marketplaceHealth} recentJobs={snapshot.recentJobs} />
    </DashboardShell>
  );
}
