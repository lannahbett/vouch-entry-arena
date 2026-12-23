import { createFileRoute } from "@tanstack/react-router";
import { extractCvFromAttachmentUrl } from "@/lib/cv-reader";
import { detectReferrerDecisionIntent, extractFirstUrl } from "@/lib/freetext-parser";
import { resolveJobMetadataFromUrl, type ResolvedJobMetadata } from "@/lib/job-resolver";
import { parseLinqWebhookPayload, sendLinqReply, verifyLinqWebhookSignature } from "@/lib/linq";
import { getServerEnv, hasServerEnv } from "@/lib/server-env";
import { hashSenderId, reportLinqUserTelemetry } from "@/lib/telemetry";
import {
  applyExtractedCvToSession,
  attachShareableFitCard,
  enrichBrainResponseWithAI,
  handleRealReferrerDecision,
  hydrateBrainSession,
  hydrateRedactedTurns,
  persistBrainSession,
  persistRedactedTurns,
  processBrainMessage,
} from "@/lib/vouch-engine";
import {
  findPendingReferralForReferrerPhone,
  hydrateVouchStore,
  markReferrerOptedInByPhone,
  markReferrerOptedOutByPhone,
  persistVouchStore,
} from "@/lib/vouch-store";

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
  const hasAttachments = Boolean(parsed.attachments && parsed.attachments.length > 0);
  if (
    parsed.eventType !== "message.received" ||
    parsed.isFromMe ||
    (!parsed.text && !hasAttachments)
  ) {
    return Response.json(
      { ok: true, ignored: true, eventType: parsed.eventType, eventId: parsed.eventId },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  const msIngestKey = deps.msIngestKey ?? getServerEnv("MS_INGEST_KEY");
  const msProjectId = deps.msProjectId ?? getServerEnv("MS_PROJECT_ID");
  const apiKey = deps.apiKey ?? getServerEnv("LINQ_API_KEY");
  const upperText = parsed.text.trim().toUpperCase();

  await hydrateVouchStore();

  // Honor STOP and START/REFER re-opt-in for verified referrers as well as seekers
  if (
    (upperText === "STOP" || upperText === "UNSUBSCRIBE" || upperText === "PARAR") &&
    parsed.senderHandle
  ) {
    markReferrerOptedOutByPhone(parsed.senderHandle);
    await persistVouchStore();
  } else if ((upperText === "START" || upperText === "REFER") && parsed.senderHandle) {
    if (markReferrerOptedInByPhone(parsed.senderHandle)) {
      await persistVouchStore();
    }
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

  // 1. Check if this inbound text is a real verified referrer answering YES / FLAG / NO (exact or natural)
  const referrerDecision = detectReferrerDecisionIntent(parsed.text);
  const pendingForReferrer = parsed.senderHandle
    ? findPendingReferralForReferrerPhone(parsed.senderHandle)
    : undefined;
  if (parsed.senderHandle && referrerDecision && pendingForReferrer) {
    await Promise.all([
      hydrateBrainSession(pendingForReferrer.seekerSessionId),
      hydrateRedactedTurns(),
    ]);
    const decisionResult = handleRealReferrerDecision({
      referrerPhone: parsed.senderHandle,
      decision: referrerDecision,
      ...(deps.nowMs !== undefined ? { nowMs: deps.nowMs } : {}),
    });

    if (decisionResult) {
      await Promise.all([
        persistVouchStore(),
        persistBrainSession(decisionResult.request.seekerSessionId),
        persistRedactedTurns(),
      ]);
      let repliedCount = 0;
      let seekerNotified = false;

      if (apiKey) {
        const refSend = await sendLinqReply({
          apiKey,
          ...(parsed.chatId ? { chatId: parsed.chatId } : {}),
          toHandle: parsed.senderHandle,
          text: decisionResult.referrerReply,
          idempotencyKey: `${parsed.eventId}-ref`,
          ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
        });
        if (refSend.ok) repliedCount += 1;

        if (decisionResult.seekerNotify.chatId || decisionResult.seekerNotify.phone) {
          const seekerSend = await sendLinqReply({
            apiKey,
            ...(decisionResult.seekerNotify.chatId
              ? { chatId: decisionResult.seekerNotify.chatId }
              : {}),
            ...(decisionResult.seekerNotify.phone
              ? { toHandle: decisionResult.seekerNotify.phone }
              : {}),
            text: decisionResult.seekerNotify.text,
            idempotencyKey: `${parsed.eventId}-seeker`,
            ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
          });
          seekerNotified = seekerSend.ok;
        }
      }

      const telemetry = await telemetryPromise;
      return Response.json(
        {
          ok: true,
          mode: "referrer_decision",
          decision: decisionResult.decision,
          eventId: parsed.eventId,
          repliedCount,
          seekerNotified,
          telemetrySent: telemetry.sent,
        },
        { status: 200, headers: { "cache-control": "no-store" } },
      );
    }
  }

  // 2. Otherwise process as a seeker (or employer PILOT) conversation
  const sessionSecret = msIngestKey ?? webhookSecret;
  const senderKey = parsed.senderHandle
    ? await hashSenderId(parsed.senderHandle, sessionSecret)
    : `chat_${parsed.chatId ?? parsed.eventId}`;

  const sessionId = `linq:${senderKey}`;
  const inlineUrl = extractFirstUrl(parsed.text);
  const [, , jobMeta] = await Promise.all([
    hydrateBrainSession(sessionId),
    hydrateRedactedTurns(),
    inlineUrl
      ? resolveJobMetadataFromUrl(
          inlineUrl,
          deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : undefined,
        )
      : Promise.resolve<ResolvedJobMetadata>({}),
  ]);

  // If the seeker attached a PDF/text CV over iMessage, extract skills/background & run AI fit check!
  const cvAttachment = parsed.attachments?.find((a) => {
    const mime = (a.mimeType ?? "").toLowerCase();
    const name = (a.filename ?? "").toLowerCase();
    return (
      mime.includes("pdf") ||
      mime.includes("text/plain") ||
      name.endsWith(".pdf") ||
      name.endsWith(".txt") ||
      (!mime && !name)
    );
  });

  let brainResult;
  if (cvAttachment && !parsed.text) {
    const extracted = await extractCvFromAttachmentUrl({
      url: cvAttachment.url,
      ...(cvAttachment.mimeType ? { mimeType: cvAttachment.mimeType } : {}),
      ...(cvAttachment.filename ? { fileName: cvAttachment.filename } : {}),
      ...(apiKey ? { linqApiKey: apiKey } : {}),
      ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
    });
    if (extracted.ok) {
      brainResult = await applyExtractedCvToSession({
        sessionId,
        ...(parsed.senderHandle ? { seekerPhone: parsed.senderHandle } : {}),
        channel: "linq",
        ...(extracted.fileName ? { fileName: extracted.fileName } : {}),
        summary: extracted.summary,
        skills: extracted.skills,
        schools: extracted.schools,
        employers: extracted.employers,
        ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
      });
    } else {
      brainResult = {
        ok: true as const,
        sessionId,
        stage: "awaiting_job" as const,
        replies: [
          extracted.needsPaste
            ? extracted.error
            : `I received your attachment, but couldn't read it (${extracted.error}). Please send a PDF under 4 MB or text "SKILLS: ..." instead.`,
        ],
        simulation: false,
        privacyNotice: "Contact details remain private until a verified employee replies YES.",
      };
    }
  } else {
    // If both CV attachment and text (e.g. a job link!) were sent together, extract CV first then evaluate text
    if (cvAttachment) {
      const extracted = await extractCvFromAttachmentUrl({
        url: cvAttachment.url,
        ...(cvAttachment.mimeType ? { mimeType: cvAttachment.mimeType } : {}),
        ...(cvAttachment.filename ? { fileName: cvAttachment.filename } : {}),
        ...(apiKey ? { linqApiKey: apiKey } : {}),
        ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
      });
      if (extracted.ok) {
        await applyExtractedCvToSession({
          sessionId,
          ...(parsed.senderHandle ? { seekerPhone: parsed.senderHandle } : {}),
          channel: "linq",
          ...(extracted.fileName ? { fileName: extracted.fileName } : {}),
          summary: extracted.summary,
          skills: extracted.skills,
          schools: extracted.schools,
          employers: extracted.employers,
          ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
        });
      }
    }

    const brainReq = {
      sessionId,
      message: parsed.text,
      role: "seeker" as const,
      channel: "linq" as const,
      messageId: parsed.eventId,
      ...(parsed.chatId ? { seekerChatId: parsed.chatId } : {}),
      ...(parsed.senderHandle ? { seekerPhone: parsed.senderHandle } : {}),
      ...(jobMeta.title ? { resolvedJobTitle: jobMeta.title } : {}),
      ...(jobMeta.company ? { resolvedJobCompany: jobMeta.company } : {}),
      ...(jobMeta.blocked ? { resolvedJobBlocked: true } : {}),
      ...(jobMeta.notFound ? { resolvedJobUnreachable: true } : {}),
    };
    const baseBrainResult = processBrainMessage(brainReq);
    brainResult = baseBrainResult.duplicate
      ? baseBrainResult
      : await attachShareableFitCard(
          await enrichBrainResponseWithAI(brainReq, baseBrainResult),
          parsed.senderHandle ? { seekerPhone: parsed.senderHandle } : undefined,
        );
  }

  if (brainResult.duplicate) {
    return Response.json(
      { ok: true, duplicate: true, eventId: parsed.eventId },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  await Promise.all([persistVouchStore(), persistBrainSession(sessionId), persistRedactedTurns()]);

  let repliedCount = 0;
  let referrerNotified = false;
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

  // If ASK matched a real verified referrer, dispatch the anonymous request to their iMessage line
  if (apiKey && brainResult.realReferrerDispatch) {
    const dispatchRes = await sendLinqReply({
      apiKey,
      toHandle: brainResult.realReferrerDispatch.toPhone,
      text: brainResult.realReferrerDispatch.text,
      idempotencyKey: `req-${brainResult.realReferrerDispatch.requestId}`,
      ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
    });
    referrerNotified = dispatchRes.ok;
    if (!dispatchRes.ok && !sendError) {
      sendError = dispatchRes.error ?? `Referrer notify HTTP ${dispatchRes.status}`;
    }
  }

  const telemetry = await telemetryPromise;

  return Response.json(
    {
      ok: true,
      eventId: parsed.eventId,
      stage: brainResult.stage,
      repliedCount,
      referrerNotified,
      telemetrySent: telemetry.sent,
      ...(sendError ? { replyWarning: sendError } : {}),
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/webhooks/linq")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => handleLinqWebhookGet(),
      POST: async ({ request }) => handleLinqWebhookPost(request),
    },
  },
});
