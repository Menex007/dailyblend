import { DashboardShell, loadDashboardWorkspace } from "@/components/layout/dashboard-shell-loader";
import { AnalyticsClient } from "@/components/radar/analytics-client";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const snapshot = await loadDashboardWorkspace();

  return (
    <DashboardShell snapshot={snapshot}>
      <AnalyticsClient records={snapshot.performance} />
    </DashboardShell>
  );
}
