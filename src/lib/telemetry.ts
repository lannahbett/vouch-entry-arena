/**
 * Merry Shipmas privacy-safe server-side telemetry (channel: "linq").
 *
 * Hashes the inbound sender handle with HMAC-SHA256 using MS_INGEST_KEY -> `u_<24 hex>`
 * and POSTs `{ project_id, channel: "linq", hashed_person_id }` to
 * `https://app.merryshipmas.com/api/v1/public/users` with `X-MS-Ingest-Key`.
 *
 * Raw phone numbers never leave this server and are never logged.
 */

const MS_USERS_ENDPOINT = "https://app.merryshipmas.com/api/v1/public/users";
const DEFAULT_PROJECT_ID = "vouch-a1105d";
const TELEMETRY_TIMEOUT_MS = 4000;

function bytesToHex(bytes: Uint8Array): string {
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += (bytes[i] ?? 0).toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Deterministically hashes a sender identifier into `u_<24 lowercase hex>` via HMAC-SHA256.
 */
export async function hashSenderId(senderHandle: string, secretKey: string): Promise<string> {
  const normalized = senderHandle.trim().toLowerCase();
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secretKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(normalized));
  const hex = bytesToHex(new Uint8Array(digest));
  return `u_${hex.slice(0, 24)}`;
}

export type TelemetryReportResult = {
  sent: boolean;
  hashedPersonId?: string;
  status?: number;
  skippedReason?: string;
};

/**
 * Reports an inbound Linq user to Merry Shipmas telemetry.
 * Never throws so telemetry issues cannot break a real user's text conversation.
 */
export async function reportLinqUserTelemetry(params: {
  senderHandle: string;
  ingestKey?: string;
  projectId?: string;
  fetchImpl?: typeof fetch;
}): Promise<TelemetryReportResult> {
  if (!params.ingestKey) {
    return { sent: false, skippedReason: "MS_INGEST_KEY not configured" };
  }
  if (!params.senderHandle.trim()) {
    return { sent: false, skippedReason: "Missing sender handle" };
  }

  const doFetch = params.fetchImpl ?? fetch;
  const hashedPersonId = await hashSenderId(params.senderHandle, params.ingestKey);
  const projectId = params.projectId?.trim() || DEFAULT_PROJECT_ID;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TELEMETRY_TIMEOUT_MS);

  try {
    const res = await doFetch(MS_USERS_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-MS-Ingest-Key": params.ingestKey,
      },
      body: JSON.stringify({
        project_id: projectId,
        channel: "linq",
        hashed_person_id: hashedPersonId,
      }),
      signal: controller.signal,
    });
    return { sent: res.ok, hashedPersonId, status: res.status };
  } catch {
    return { sent: false, hashedPersonId, status: 0 };
  } finally {
    clearTimeout(timeout);
  }
}
