/**
 * Privacy-safe sliding-window rate limiter for Vouch API routes (v0.6.1).
 *
 * - Never stores raw client IP addresses: hashes IP headers with SHA-256 first.
 * - Uses Upstash Redis REST (`INCR` + `EXPIRE`) in production when configured,
 *   with a bounded in-memory Map fallback for single-isolate / local / test runs.
 * - 100% Web-standards only (Cloudflare Workers + Vite + Vitest compatible).
 */

import { isTestRuntime } from "./persistent-store";
import { getServerEnv } from "./server-env";

type LocalBucket = {
  count: number;
  resetAt: number;
};

const MAX_BUCKETS = 2000;
const localBuckets = new Map<string, LocalBucket>();

export function resetRateLimitForTests() {
  localBuckets.clear();
}

export async function getClientRateKey(request: Request): Promise<string> {
  const rawIp =
    request.headers.get("cf-connecting-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown-client";

  const data = new TextEncoder().encode(`vouch-rl-v1:${rawIp}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < 12; i++) {
    hex += (bytes[i] ?? 0).toString(16).padStart(2, "0");
  }
  return hex;
}

export type RateLimitResult = {
  allowed: boolean;
  count: number;
  remaining: number;
  retryAfterSeconds: number;
};

async function incrementUpstashCounter(
  redisKey: string,
  windowSeconds: number,
  fetchImpl: typeof fetch,
): Promise<number | null> {
  const url = getServerEnv("UPSTASH_REDIS_REST_URL");
  const token = getServerEnv("UPSTASH_REDIS_REST_TOKEN");
  if (!url || !token) return null;

  try {
    const endpoint = `${url.replace(/\/$/, "")}/pipeline`;
    const res = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["EXPIRE", redisKey, windowSeconds, "NX"],
      ]),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: unknown }[];
    const count = Number(data[0]?.result);
    return Number.isFinite(count) ? count : null;
  } catch {
    return null;
  }
}

export async function checkRateLimit(
  params: {
    namespace: string;
    key: string;
    limit: number;
    windowSeconds: number;
    nowMs?: number;
  },
  deps?: { fetchImpl?: typeof fetch; forceLocal?: boolean },
): Promise<RateLimitResult> {
  const nowMs = params.nowMs ?? Date.now();
  const safeKey = `vouch:rl:v1:${params.namespace}:${params.key.slice(0, 80)}`;

  // Use Upstash Redis in production; stay in-memory during Vitest unless explicitly overridden
  if (!isTestRuntime() && !deps?.forceLocal) {
    const remoteCount = await incrementUpstashCounter(
      safeKey,
      params.windowSeconds,
      deps?.fetchImpl ?? fetch,
    );
    if (remoteCount !== null) {
      const allowed = remoteCount <= params.limit;
      return {
        allowed,
        count: remoteCount,
        remaining: Math.max(0, params.limit - remoteCount),
        retryAfterSeconds: allowed ? 0 : params.windowSeconds,
      };
    }
  }

  // Bounded local in-memory bucket
  const existing = localBuckets.get(safeKey);
  if (!existing || existing.resetAt <= nowMs) {
    if (localBuckets.size >= MAX_BUCKETS) {
      const oldest = localBuckets.keys().next().value;
      if (oldest) localBuckets.delete(oldest);
    }
    const next: LocalBucket = { count: 1, resetAt: nowMs + params.windowSeconds * 1000 };
    localBuckets.set(safeKey, next);
    return {
      allowed: true,
      count: 1,
      remaining: Math.max(0, params.limit - 1),
      retryAfterSeconds: 0,
    };
  }

  existing.count += 1;
  const allowed = existing.count <= params.limit;
  const retryAfterSeconds = allowed ? 0 : Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000));
  return {
    allowed,
    count: existing.count,
    remaining: Math.max(0, params.limit - existing.count),
    retryAfterSeconds,
  };
}
