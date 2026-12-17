/**
 * Stateless HMAC-SHA256 signed token helper (Web Crypto API only).
 * Used so work-email verification and consent links survive Cloudflare Worker isolate restarts.
 */

import { isTestRuntime } from "./persistent-store";
import { getServerEnv } from "./server-env";

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

function isProductionBuild(): boolean {
  if (isTestRuntime()) return false;
  if (typeof process !== "undefined" && process.env) {
    return process.env["NODE_ENV"] === "production";
  }
  return true;
}

export function getSigningSecret(override?: string): string {
  const configured =
    override?.trim() ||
    getServerEnv("VOUCH_SIGNING_SECRET") ||
    getServerEnv("LINQ_WEBHOOK_SECRET") ||
    getServerEnv("LINQ_API_KEY");
  if (configured) return configured;

  // Fail closed in production so signed tokens never fall back to a hardcoded dev literal
  if (isProductionBuild()) {
    throw new Error(
      "Signing secret is not configured (set VOUCH_SIGNING_SECRET or LINQ_WEBHOOK_SECRET).",
    );
  }
  return "vouch-local-dev-signing-secret";
}

async function hmacSha256(data: string, secret: string): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return new Uint8Array(sig);
}

export async function signJsonToken(payload: unknown, secretOverride?: string): Promise<string> {
  const secret = getSigningSecret(secretOverride);
  const encoded = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sigBytes = await hmacSha256(encoded, secret);
  return `${encoded}.${bytesToBase64Url(sigBytes)}`;
}

export async function verifyJsonToken<T>(
  token: string,
  secretOverride?: string,
): Promise<T | null> {
  const parts = token.trim().split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [encoded, providedSig] = parts;
  const secret = getSigningSecret(secretOverride);

  try {
    const expectedBytes = await hmacSha256(encoded, secret);
    const providedBytes = base64UrlToBytes(providedSig);
    if (!constantTimeEqual(expectedBytes, providedBytes)) {
      return null;
    }
    const jsonText = new TextDecoder().decode(base64UrlToBytes(encoded));
    return JSON.parse(jsonText) as T;
  } catch {
    return null;
  }
}
