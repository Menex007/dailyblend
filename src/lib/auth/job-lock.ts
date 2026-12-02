import { createServiceRoleClient } from "@/lib/supabase/admin";

interface ActiveJobLock {
  executionId: string;
  acquiredAtMs: number;
  expiresAtMs: number;
  dbJobId?: string;
}

const globalForLocks = globalThis as unknown as {
  __trendRadarJobLocks?: Map<string, ActiveJobLock>;
};

function getLocks(): Map<string, ActiveJobLock> {
  if (!globalForLocks.__trendRadarJobLocks) {
    globalForLocks.__trendRadarJobLocks = new Map();
  }
  return globalForLocks.__trendRadarJobLocks;
}

export function acquireCronJobLock(
  jobName: string,
  ttlMs = 120_000,
): { acquired: true; executionId: string } | { acquired: false; activeExecutionId: string } {
  const locks = getLocks();
  const now = Date.now();
  const current = locks.get(jobName);

  if (current && now < current.expiresAtMs) {
    return { acquired: false, activeExecutionId: current.executionId };
  }

  const executionId = `${jobName}-${now}-${Math.random().toString(36).slice(2, 8)}`;
  locks.set(jobName, {
    executionId,
    acquiredAtMs: now,
    expiresAtMs: now + ttlMs,
  });
  return { acquired: true, executionId };
}

export function releaseCronJobLock(jobName: string, executionId: string): void {
  const locks = getLocks();
  const current = locks.get(jobName);
  if (current && current.executionId === executionId) {
    locks.delete(jobName);
  }
}

const JOB_TYPE_MAP: Record<string, string> = {
  "ingest-feeds": "feed_refresh",
  "recalculate-trends": "trend_recalculate",
  "check-prices": "price_monitor",
  "daily-winners": "daily_winners",
};

/**
 * Distributed overlap guard for stateless Cloudflare Workers / serverless isolates:
 * uses Supabase discovery_jobs table when configured, plus in-isolate mutex.
 */
export async function acquireDistributedCronLock(
  jobName: string,
  ttlMs = 120_000,
): Promise<{ acquired: true; executionId: string; dbJobId?: string } | { acquired: false; activeExecutionId: string }> {
  const local = acquireCronJobLock(jobName, ttlMs);
  if (!local.acquired) return local;

  const admin = createServiceRoleClient();
  const mappedJobType = JOB_TYPE_MAP[jobName] ?? "feed_refresh";
  if (!admin) return local;

  const cutoffIso = new Date(Date.now() - ttlMs).toISOString();
  const { data: activeRows } = await admin
    .from("discovery_jobs")
    .select("id")
    .eq("job_type", mappedJobType)
    .eq("status", "running")
    .gte("started_at", cutoffIso)
    .limit(1);

  if (activeRows && activeRows.length > 0) {
    releaseCronJobLock(jobName, local.executionId);
    return {
      acquired: false,
      activeExecutionId: String(activeRows[0]!.id),
    };
  }

  const { data: inserted } = await admin
    .from("discovery_jobs")
    .insert({
      job_type: mappedJobType,
      triggered_by: "cron",
      status: "running",
      started_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (inserted?.id) {
    const entry = getLocks().get(jobName);
    if (entry) entry.dbJobId = String(inserted.id);
    return { acquired: true, executionId: local.executionId, dbJobId: String(inserted.id) };
  }

  return local;
}

export async function releaseDistributedCronLock(
  jobName: string,
  executionId: string,
  status: "succeeded" | "failed" = "succeeded",
  errorSummary?: string,
): Promise<void> {
  const dbJobId = getLocks().get(jobName)?.dbJobId;
  releaseCronJobLock(jobName, executionId);

  if (!dbJobId) return;
  const admin = createServiceRoleClient();
  if (!admin) return;

  await admin
    .from("discovery_jobs")
    .update({
      status,
      error_summary: errorSummary ?? null,
      completed_at: new Date().toISOString(),
    })
    .eq("id", dbJobId);
}
