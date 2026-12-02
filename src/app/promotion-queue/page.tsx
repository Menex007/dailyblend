import { DashboardShell, loadDashboardWorkspace } from "@/components/layout/dashboard-shell-loader";
import { PromotionQueueClient } from "@/components/radar/promotion-queue-client";

export const dynamic = "force-dynamic";

export default async function PromotionQueuePage() {
  const snapshot = await loadDashboardWorkspace();

  return (
    <DashboardShell snapshot={snapshot}>
      <PromotionQueueClient items={snapshot.promotions} />
    </DashboardShell>
  );
}
