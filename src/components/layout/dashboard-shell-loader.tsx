import React from "react";
import { AppShell } from "@/components/layout/app-shell";
import { getWorkspaceSnapshot, type WorkspaceSnapshot } from "@/lib/data/workspace-store";
import { formatRelativeHours } from "@/lib/utils";

export async function loadDashboardWorkspace(options: { includeDemo?: boolean } = {}): Promise<WorkspaceSnapshot> {
  return getWorkspaceSnapshot(options);
}

export function DashboardShell({
  snapshot,
  children,
}: {
  snapshot: WorkspaceSnapshot;
  children: React.ReactNode;
}) {
  const latestProductTimestamp = snapshot.products[0]?.lastUpdatedAt ?? null;
  const lastSyncTimestamp = snapshot.recentJobs[0]?.startedAt ?? latestProductTimestamp;

  return (
    <AppShell
      mode={snapshot.mode}
      demoSandboxAllowed={snapshot.demoSandboxAllowed}
      lastUpdatedLabel={formatRelativeHours(lastSyncTimestamp)}
    >
      {children}
    </AppShell>
  );
}
