/**
 * Zero-dependency persistent key-value adapter for Cloudflare Workers / Lovable Cloud.
 *
 * Automatically uses whichever durable backend is configured in env:
 * 1. Cloudflare KV binding (`VOUCH_KV`)
 * 2. Upstash Redis REST (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`)
 * 3. Supabase / Lovable Cloud REST (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`, table `vouch_kv`)
 * 4. In-memory fallback when none is configured yet.
 */

import { getRuntimeBinding, getServerEnv } from "./server-env";

type KvLike = {
  get: (key: string) => Promise<string | null>;
  put: (key: string, value: string) => Promise<void>;
};

export type PersistenceMode = "kv" | "upstash" | "supabase" | "memory";

const STORAGE_TIMEOUT_MS = 3500;

/**
 * Returns true when running inside automated tests (Vitest / NODE_ENV=test).
 * Prevents CI or Lovable's test runner from ever reading/writing production Upstash, KV, or Supabase.
 */
export function isTestRuntime(): boolean {
  if (typeof process !== "undefined" && process.env) {
    if (process.env["VITEST"] === "true" || process.env["VITEST"] === "1") return true;
    if (process.env["NODE_ENV"] === "test") return true;
  }
  return false;
}

function getKvBinding(): KvLike | null {
  const binding = getRuntimeBinding("VOUCH_KV");
  if (
    binding &&
    typeof binding === "object" &&
    typeof (binding as Partial<KvLike>).get === "function" &&
    typeof (binding as Partial<KvLike>).put === "function"
  ) {
    return binding as KvLike;
  }
  return null;
}

export function getPersistenceMode(): PersistenceMode {
  if (isTestRuntime()) return "memory";
  if (getKvBinding()) return "kv";
  if (getServerEnv("UPSTASH_REDIS_REST_URL") && getServerEnv("UPSTASH_REDIS_REST_TOKEN")) {
    return "upstash";
  }
  if (getServerEnv("SUPABASE_URL") && getServerEnv("SUPABASE_SERVICE_ROLE_KEY")) {
    return "supabase";
  }
  return "memory";
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), STORAGE_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function readPersistentJson<T>(key: string): Promise<T | null> {
  const mode = getPersistenceMode();
  if (mode === "memory") return null;

  try {
    if (mode === "kv") {
      const kv = getKvBinding();
      if (!kv) return null;
      const raw = await kv.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    }

    if (mode === "upstash") {
      const base = (getServerEnv("UPSTASH_REDIS_REST_URL") ?? "").replace(/\/+$/, "");
      const token = getServerEnv("UPSTASH_REDIS_REST_TOKEN") ?? "";
      const res = await fetchWithTimeout(`${base}/get/${encodeURIComponent(key)}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { result?: unknown };
      if (typeof body.result === "string" && body.result.length > 0) {
        return JSON.parse(body.result) as T;
      }
      return null;
    }

    if (mode === "supabase") {
      const base = (getServerEnv("SUPABASE_URL") ?? "").replace(/\/+$/, "");
      const serviceKey = getServerEnv("SUPABASE_SERVICE_ROLE_KEY") ?? "";
      const res = await fetchWithTimeout(
        `${base}/rest/v1/vouch_kv?key=eq.${encodeURIComponent(key)}&select=value&limit=1`,
        {
          method: "GET",
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
        },
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as { value?: T }[];
      return rows[0]?.value ?? null;
    }
  } catch {
    return null;
  }

  return null;
}

export async function writePersistentJson<T>(key: string, value: T): Promise<boolean> {
  const mode = getPersistenceMode();
  if (mode === "memory") return false;

  try {
    if (mode === "kv") {
      const kv = getKvBinding();
      if (!kv) return false;
      await kv.put(key, JSON.stringify(value));
      return true;
    }

    if (mode === "upstash") {
      const base = (getServerEnv("UPSTASH_REDIS_REST_URL") ?? "").replace(/\/+$/, "");
      const token = getServerEnv("UPSTASH_REDIS_REST_TOKEN") ?? "";
      const res = await fetchWithTimeout(`${base}/set/${encodeURIComponent(key)}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "text/plain; charset=utf-8",
        },
        body: JSON.stringify(value),
      });
      return res.ok;
    }

    if (mode === "supabase") {
      const base = (getServerEnv("SUPABASE_URL") ?? "").replace(/\/+$/, "");
      const serviceKey = getServerEnv("SUPABASE_SERVICE_ROLE_KEY") ?? "";
      const res = await fetchWithTimeout(`${base}/rest/v1/vouch_kv`, {
        method: "POST",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates",
        },
        body: JSON.stringify({
          key,
          value,
          updated_at: new Date().toISOString(),
        }),
      });
      return res.ok;
    }
  } catch {
    return false;
  }

  return false;
}
