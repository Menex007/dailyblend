import crypto from "node:crypto";

export interface CronAuthResult {
  authorized: boolean;
  reason?: string;
}

/**
 * Validates Authorization: Bearer <CRON_SECRET> using constant-time comparison.
 */
export function verifyCronRequest(authHeader: string | null): CronAuthResult {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret) {
    return {
      authorized: false,
      reason: "CRON_SECRET is not configured on the server.",
    };
  }

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return {
      authorized: false,
      reason: "Missing or malformed Authorization Bearer header.",
    };
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    return {
      authorized: false,
      reason: "Empty Bearer token.",
    };
  }

  const expectedBuf = Buffer.from(configuredSecret, "utf8");
  const receivedBuf = Buffer.from(token, "utf8");

  if (expectedBuf.length !== receivedBuf.length) {
    return { authorized: false, reason: "Invalid cron token." };
  }

  const valid = crypto.timingSafeEqual(expectedBuf, receivedBuf);
  return valid
    ? { authorized: true }
    : { authorized: false, reason: "Invalid cron token." };
}
