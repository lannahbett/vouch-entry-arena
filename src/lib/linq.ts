/**
 * Linq Partner API v3 integration:
 * - Standard Webhooks signature verification (whsec_ secret, 300s replay guard, constant-time compare)
 * - Inbound webhook parser supporting both 2026-02-03 and 2025-01-01 payload envelopes
 * - Outbound iMessage/RCS/SMS reply sender with idempotency_key
 *
 * Uses Web Crypto API only (Cloudflare Workers + Node 20+ compatible).
 */

const LINQ_API_BASE = "https://api.linqapp.com/api/partner/v3";
const REPLAY_TOLERANCE_SECONDS = 300;
const SEND_TIMEOUT_MS = 8000;

export type WebhookVerifyResult =
  { ok: true; webhookId: string; timestampSeconds: number } | { ok: false; reason: string };

export type LinqAttachment = {
  url: string;
  mimeType?: string;
  filename?: string;
};

export type ParsedLinqInbound = {
  eventType: string;
  eventId: string;
  chatId?: string;
  messageId?: string;
  senderHandle?: string;
  isFromMe: boolean;
  text: string;
  attachments?: LinqAttachment[];
};

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.trim();
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

/**
 * Signs a payload with Standard Webhooks format (`v1,<base64>`).
 * Used internally for verification and unit tests.
 */
export async function computeStandardWebhookSignature(
  secret: string,
  webhookId: string,
  webhookTimestamp: string,
  rawBody: string,
): Promise<string> {
  const secretBody = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const keyBytes = base64ToBytes(secretBody);
  const keyBuffer = keyBytes.buffer.slice(
    keyBytes.byteOffset,
    keyBytes.byteOffset + keyBytes.byteLength,
  ) as ArrayBuffer;
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`;
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    new TextEncoder().encode(signedContent),
  );
  return `v1,${bytesToBase64(new Uint8Array(sigBuffer))}`;
}

/**
 * Verifies Linq Standard Webhooks headers:
 * - webhook-id
 * - webhook-timestamp (must be within +/- 300 seconds)
 * - webhook-signature (space-separated tokens containing `v1,<base64>`)
 */
export async function verifyLinqWebhookSignature(
  secret: string,
  rawBody: string,
  headers: Headers,
  nowMs: number = Date.now(),
): Promise<WebhookVerifyResult> {
  const webhookId = headers.get("webhook-id")?.trim() ?? "";
  const webhookTimestamp = headers.get("webhook-timestamp")?.trim() ?? "";
  const webhookSignature = headers.get("webhook-signature")?.trim() ?? "";

  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    return {
      ok: false,
      reason:
        "Missing required Standard Webhooks headers (webhook-id, webhook-timestamp, webhook-signature).",
    };
  }

  const timestampSeconds = Number(webhookTimestamp);
  if (!Number.isFinite(timestampSeconds) || !Number.isInteger(timestampSeconds)) {
    return { ok: false, reason: "Invalid webhook-timestamp header." };
  }

  const nowSeconds = Math.floor(nowMs / 1000);
  if (Math.abs(nowSeconds - timestampSeconds) > REPLAY_TOLERANCE_SECONDS) {
    return {
      ok: false,
      reason: "Webhook timestamp outside 300-second replay window.",
    };
  }

  let expectedFull: string;
  try {
    expectedFull = await computeStandardWebhookSignature(
      secret,
      webhookId,
      webhookTimestamp,
      rawBody,
    );
  } catch {
    return { ok: false, reason: "Invalid webhook signing secret format." };
  }

  const expectedBytes = base64ToBytes(expectedFull.slice(3));
  const candidates = webhookSignature.split(/\s+/).filter(Boolean);

  for (const token of candidates) {
    if (!token.startsWith("v1,")) continue;
    try {
      const candidateBytes = base64ToBytes(token.slice(3));
      if (constantTimeEqual(expectedBytes, candidateBytes)) {
        return { ok: true, webhookId, timestampSeconds };
      }
    } catch {
      // Ignore malformed candidate token and check next
    }
  }

  return { ok: false, reason: "Webhook signature mismatch." };
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asString(val: unknown): string | undefined {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : undefined;
}

function extractPartsText(parts: unknown): string {
  if (!Array.isArray(parts)) return "";
  const chunks: string[] = [];
  for (const item of parts) {
    const part = asRecord(item);
    if (!part) continue;
    const type = asString(part["type"]);
    const value = asString(part["value"]);
    if ((type === "text" || type === "link") && value) {
      chunks.push(value);
    }
  }
  return chunks.join("\n").trim();
}

function extractPartsAttachments(parts: unknown): LinqAttachment[] {
  if (!Array.isArray(parts)) return [];
  const out: LinqAttachment[] = [];
  for (const item of parts) {
    const part = asRecord(item);
    if (!part) continue;
    const type = (asString(part["type"]) ?? "").toLowerCase();
    if (type !== "media" && type !== "file" && type !== "attachment" && type !== "document") {
      continue;
    }
    const url = asString(part["url"]) ?? asString(part["media_url"]) ?? asString(part["value"]);
    if (!url || !/^https?:\/\//i.test(url)) continue;
    const mimeType =
      asString(part["mime_type"]) ?? asString(part["mimeType"]) ?? asString(part["content_type"]);
    const filename =
      asString(part["filename"]) ?? asString(part["file_name"]) ?? asString(part["name"]);
    out.push({
      url,
      ...(mimeType ? { mimeType } : {}),
      ...(filename ? { filename } : {}),
    });
  }
  return out;
}

/**
 * Parses a Linq v3 webhook payload (both `2026-02-03` and `2025-01-01` formats).
 */
export function parseLinqWebhookPayload(payload: unknown): ParsedLinqInbound | null {
  const root = asRecord(payload);
  if (!root) return null;

  const eventType = asString(root["event_type"]) ?? "";
  const eventId = asString(root["event_id"]) ?? "";
  const data = asRecord(root["data"]);

  if (!eventType || !data) return null;

  // 2026-02-03 fields
  const chatObj = asRecord(data["chat"]);
  const senderHandleObj = asRecord(data["sender_handle"]);
  const direction = asString(data["direction"]);

  // 2025-01-01 fields
  const fromHandleObj = asRecord(data["from_handle"]);
  const legacyMessage = asRecord(data["message"]);

  const chatId = asString(chatObj?.["id"]) ?? asString(data["chat_id"]);
  const messageId =
    asString(data["id"]) ?? asString(legacyMessage?.["id"]) ?? (eventId || undefined);
  const senderHandle =
    asString(senderHandleObj?.["handle"]) ??
    asString(fromHandleObj?.["handle"]) ??
    asString(data["from"]);

  const isFromMe =
    senderHandleObj?.["is_me"] === true ||
    fromHandleObj?.["is_me"] === true ||
    data["is_from_me"] === true ||
    direction === "outbound";

  const text =
    extractPartsText(data["parts"]) ||
    extractPartsText(legacyMessage?.["parts"]) ||
    asString(data["text"]) ||
    "";

  const attachments = [
    ...extractPartsAttachments(data["parts"]),
    ...extractPartsAttachments(legacyMessage?.["parts"]),
  ];

  const parsed: ParsedLinqInbound = {
    eventType,
    eventId: eventId || messageId || crypto.randomUUID(),
    isFromMe,
    text,
    ...(attachments.length > 0 ? { attachments } : {}),
  };
  if (chatId !== undefined) parsed.chatId = chatId;
  if (messageId !== undefined) parsed.messageId = messageId;
  if (senderHandle !== undefined) parsed.senderHandle = senderHandle;

  return parsed;
}

export type LinqSendResult = {
  ok: boolean;
  status: number;
  error?: string;
};

/**
 * Sends a text message back through Linq Partner API v3.
 * Prefers replying into the existing `chatId`; falls back to `POST /messages` by handle if needed.
 */
export async function sendLinqReply(params: {
  apiKey: string;
  chatId?: string;
  toHandle?: string;
  text: string;
  idempotencyKey?: string;
  fetchImpl?: typeof fetch;
}): Promise<LinqSendResult> {
  const doFetch = params.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);

  const messageBody: Record<string, unknown> = {
    parts: [{ type: "text", value: params.text }],
  };
  if (params.idempotencyKey) {
    messageBody["idempotency_key"] = params.idempotencyKey.slice(0, 255);
  }

  let url: string;
  let body: Record<string, unknown>;

  if (params.chatId) {
    url = `${LINQ_API_BASE}/chats/${encodeURIComponent(params.chatId)}/messages`;
    body = { message: messageBody };
  } else if (params.toHandle) {
    url = `${LINQ_API_BASE}/messages`;
    body = { to: [params.toHandle], message: messageBody };
  } else {
    clearTimeout(timeout);
    return { ok: false, status: 400, error: "Neither chatId nor toHandle provided." };
  }

  try {
    const response = await doFetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: `Linq API responded with HTTP ${response.status}`,
      };
    }
    return { ok: true, status: response.status };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : "Network error sending Linq reply",
    };
  } finally {
    clearTimeout(timeout);
  }
}
