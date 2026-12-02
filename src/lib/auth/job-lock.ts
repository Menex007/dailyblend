interface ActiveJobLock {
  executionId: string;
  acquiredAtMs: number;
  expiresAtMs: number;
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
