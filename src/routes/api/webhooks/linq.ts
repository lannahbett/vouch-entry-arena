import { createFileRoute } from "@tanstack/react-router";
import { parseLinqWebhookPayload, sendLinqReply, verifyLinqWebhookSignature } from "@/lib/linq";
import { getServerEnv, hasServerEnv } from "@/lib/server-env";
import { hashSenderId, reportLinqUserTelemetry } from "@/lib/telemetry";
import { processBrainMessage } from "@/lib/vouch-engine";

export type LinqWebhookDeps = {
  webhookSecret?: string;
  apiKey?: string;
  msIngestKey?: string;
  msProjectId?: string;
  fetchImpl?: typeof fetch;
  nowMs?: number;
};

export function handleLinqWebhookGet(): Response {
  return Response.json(
    {
      ok: true,
      endpoint: "/api/webhooks/linq",
      configured: {
        webhookSecret: hasServerEnv("LINQ_WEBHOOK_SECRET"),
        apiKey: hasServerEnv("LINQ_API_KEY"),
        telemetryKey: hasServerEnv("MS_INGEST_KEY"),
      },
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export async function handleLinqWebhookPost(
  request: Request,
  deps: LinqWebhookDeps = {},
): Promise<Response> {
  const webhookSecret = deps.webhookSecret ?? getServerEnv("LINQ_WEBHOOK_SECRET");
  if (!webhookSecret) {
    return Response.json(
      { ok: false, error: "LINQ_WEBHOOK_SECRET is not configured on the server." },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  const rawBody = await request.text();
  const verify = await verifyLinqWebhookSignature(
    webhookSecret,
    rawBody,
    request.headers,
    deps.nowMs,
  );
  if (!verify.ok) {
    return Response.json(
      { ok: false, error: verify.reason },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON webhook payload." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const parsed = parseLinqWebhookPayload(payload);
  if (!parsed) {
    return Response.json(
      { ok: false, error: "Unrecognized Linq webhook envelope." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  // Acknowledge non-inbound or outbound events cleanly without replying
  if (parsed.eventType !== "message.received" || parsed.isFromMe || !parsed.text) {
    return Response.json(
      { ok: true, ignored: true, eventType: parsed.eventType, eventId: parsed.eventId },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  const msIngestKey = deps.msIngestKey ?? getServerEnv("MS_INGEST_KEY");
  const msProjectId = deps.msProjectId ?? getServerEnv("MS_PROJECT_ID");
  const apiKey = deps.apiKey ?? getServerEnv("LINQ_API_KEY");

  // Derive a privacy-safe hashed session key from senderHandle so raw phone numbers are never stored in logs
  const sessionSecret = msIngestKey ?? webhookSecret;
  const senderKey = parsed.senderHandle
    ? await hashSenderId(parsed.senderHandle, sessionSecret)
    : `chat_${parsed.chatId ?? parsed.eventId}`;

  const brainResult = processBrainMessage({
    sessionId: `linq:${senderKey}`,
    message: parsed.text,
    role: "seeker",
    channel: "linq",
    messageId: parsed.eventId,
  });

  // Duplicate webhook delivery: already processed -> 200 OK without sending duplicate replies
  if (brainResult.duplicate) {
    return Response.json(
      { ok: true, duplicate: true, eventId: parsed.eventId },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  // Report privacy-safe HMAC-hashed user to Merry Shipmas (channel: "linq")
  const telemetryPromise = parsed.senderHandle
    ? reportLinqUserTelemetry({
        senderHandle: parsed.senderHandle,
        ...(msIngestKey ? { ingestKey: msIngestKey } : {}),
        ...(msProjectId ? { projectId: msProjectId } : {}),
        ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
      })
    : Promise.resolve({ sent: false, skippedReason: "No sender handle" });

  // Send outbound replies through Linq Partner API v3
  let repliedCount = 0;
  let sendError: string | undefined;

  if (apiKey && brainResult.replies.length > 0) {
    for (let i = 0; i < brainResult.replies.length; i++) {
      const replyText = brainResult.replies[i];
      if (!replyText) continue;
      const sendRes = await sendLinqReply({
        apiKey,
        ...(parsed.chatId ? { chatId: parsed.chatId } : {}),
        ...(parsed.senderHandle ? { toHandle: parsed.senderHandle } : {}),
        text: replyText,
        idempotencyKey: `${parsed.eventId}-${i}`,
        ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
      });
      if (sendRes.ok) {
        repliedCount++;
      } else {
        sendError = sendRes.error ?? `HTTP ${sendRes.status}`;
      }
    }
  }

  const telemetry = await telemetryPromise;

  return Response.json(
    {
      ok: true,
      eventId: parsed.eventId,
      stage: brainResult.stage,
      repliedCount,
      telemetrySent: telemetry.sent,
      ...(sendError ? { replyWarning: sendError } : {}),
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/webhooks/linq")({
  server: {
    handlers: {
      GET: async () => handleLinqWebhookGet(),
      POST: async ({ request }) => handleLinqWebhookPost(request),
    },
  },
});
