/**
 * AI query rate limit on Upstash Redis (stage 3, task 3.5).
 *
 * Limit: 12 AI queries per hour from one IP. After the limit the search
 * still works, but without AI (the stage 2 rule parser is used) and the
 * answer carries a warning. There is no hard block.
 *
 * Without UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN the limit is
 * off. Redis errors also let the request pass, so search never breaks.
 */

export const AI_RATE_LIMIT = 12;
export const AI_RATE_WINDOW_SECONDS = 60 * 60;

export interface RateLimitOptions {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  limit?: number;
  windowSeconds?: number;
}

export interface RateLimitResult {
  /** True when the request may use AI. */
  allowed: boolean;
  /** True when the limit is on (Upstash keys are set and the check worked). */
  enabled: boolean;
  limit: number;
  /** Requests left in the current hour (0 when the limit is reached). */
  remaining: number;
}

function upstashConfig(env: Record<string, string | undefined>): { url: string; token: string } | null {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ""), token };
}

/** Rate limit key: one counter per IP, reset after the window. */
export function rateLimitKey(ip: string): string {
  return `dealka:ratelimit:v1:${ip}`;
}

/**
 * First IP from the proxy headers (x-forwarded-for, then x-real-ip).
 * Returns null when no IP header is present.
 */
export function clientIpFromHeaders(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const real = headers.get("x-real-ip")?.trim();
  return real || null;
}

/**
 * Counts one request for the IP and says if AI is still allowed.
 * `allowed` is false only when the counter is above the limit.
 * Never throws: without config or on any error the request is allowed.
 */
export async function checkRateLimit(ip: string, options: RateLimitOptions = {}): Promise<RateLimitResult> {
  const env = options.env ?? process.env;
  const limit = options.limit ?? AI_RATE_LIMIT;
  const windowSeconds = options.windowSeconds ?? AI_RATE_WINDOW_SECONDS;
  const off: RateLimitResult = { allowed: true, enabled: false, limit, remaining: limit };

  const config = upstashConfig(env);
  if (!config) return off;

  try {
    const fetchImpl = options.fetchImpl ?? fetch;
    const key = rateLimitKey(ip);
    // INCR + EXPIRE NX in one pipeline: the window starts at the first request
    // and is not extended by later requests.
    const response = await fetchImpl(`${config.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, windowSeconds, "NX"],
      ]),
    });
    if (!response.ok) return off;
    const payload = (await response.json()) as { result?: unknown }[];
    if (!Array.isArray(payload)) return off;
    const count = payload[0]?.result;
    if (typeof count !== "number" || !Number.isFinite(count) || count < 1) return off;

    const remaining = Math.max(0, limit - count);
    return { allowed: count <= limit, enabled: true, limit, remaining };
  } catch {
    return off;
  }
}
