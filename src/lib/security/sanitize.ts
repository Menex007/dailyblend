const FORMULA_PREFIX_RE = /^[=+\-@\t\r]+/;

/**
 * Neutralizes spreadsheet CSV formula injection payloads (CWE-1236)
 * without corrupting legitimate punctuation inside product titles.
 */
export function sanitizeCsvText(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (FORMULA_PREFIX_RE.test(trimmed)) {
    return trimmed.replace(FORMULA_PREFIX_RE, "").trim();
  }
  return trimmed;
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower === "[::1]" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return true;
  }

  // IPv4 private / link-local ranges
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Validates external marketplace / affiliate / news URLs:
 * requires https:// and blocks private/loopback SSRF destinations.
 */
export function isSafeHttpsExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

export function sanitizePublicErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const msg = error.message;
  // Never echo secrets, bearer tokens, or internal DB connection strings
  if (/bearer|token|secret|key|password|postgres:\/\//i.test(msg)) {
    return fallback;
  }
  return msg.slice(0, 240);
}
