/**
 * Runtime environment reader that works seamlessly across:
 * - Cloudflare Workers / Lovable Cloud (env bindings passed to fetch())
 * - Node.js / Vite dev / Vitest (process.env)
 *
 * Never logs or returns secret values outside explicit server-side calls.
 */

type EnvRecord = Record<string, unknown>;

let runtimeEnv: EnvRecord = {};

export function setRuntimeEnv(env: unknown): void {
  if (env && typeof env === "object") {
    runtimeEnv = env as EnvRecord;
  }
}

export function getRuntimeBinding(key: string): unknown {
  return runtimeEnv[key];
}

export function getServerEnv(key: string): string | undefined {
  const fromBinding = runtimeEnv[key];
  if (typeof fromBinding === "string" && fromBinding.trim().length > 0) {
    return fromBinding.trim();
  }

  const fromGlobal = (globalThis as Record<string, unknown>)["__env__"];
  if (fromGlobal && typeof fromGlobal === "object") {
    const val = (fromGlobal as EnvRecord)[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }

  if (typeof process !== "undefined" && process.env) {
    const val = process.env[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }

  return undefined;
}

export function hasServerEnv(key: string): boolean {
  return Boolean(getServerEnv(key));
}
