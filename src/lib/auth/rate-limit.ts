interface RateLimitBucket {
  count: number;
  resetAtMs: number;
}

const globalForLimiter = globalThis as unknown as {
  __trendRadarRateLimits?: Map<string, RateLimitBucket>;
};

function getBuckets(): Map<string, RateLimitBucket> {
  if (!globalForLimiter.__trendRadarRateLimits) {
    globalForLimiter.__trendRadarRateLimits = new Map();
  }
  return globalForLimiter.__trendRadarRateLimits;
}

export function checkRateLimit(
  key: string,
  options: { limit: number; windowMs: number } = { limit: 30, windowMs: 60_000 },
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const buckets = getBuckets();
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || now >= existing.resetAtMs) {
    buckets.set(key, { count: 1, resetAtMs: now + options.windowMs });
    return {
      allowed: true,
      remaining: options.limit - 1,
      retryAfterSeconds: Math.ceil(options.windowMs / 1000),
    };
  }

  if (existing.count >= options.limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: options.limit - existing.count,
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000)),
  };
}
