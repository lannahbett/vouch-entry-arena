import { createFileRoute } from "@tanstack/react-router";
import { extractCvFromBase64 } from "@/lib/cv-reader";
import { extractFirstUrl } from "@/lib/freetext-parser";
import { resolveJobMetadataFromUrl, type ResolvedJobMetadata } from "@/lib/job-resolver";
import type { readPersistentJson, writePersistentJson } from "@/lib/persistent-store";
import { checkRateLimit, getClientRateKey } from "@/lib/rate-limit";
import {
  applyExtractedCvToSession,
  attachShareableFitCard,
  enrichBrainResponseWithAI,
  hydrateBrainSession,
  hydrateRedactedTurns,
  persistBrainSession,
  persistRedactedTurns,
  processBrainMessage,
  type BrainRequest,
} from "@/lib/vouch-engine";
import { hydrateVouchStore, persistVouchStore } from "@/lib/vouch-store";

const MAX_MESSAGE_LENGTH = 2000;

export async function handleBrainPost(
  request: Request,
  deps?: {
    readJson?: typeof readPersistentJson;
    writeJson?: typeof writePersistentJson;
    fetchImpl?: typeof fetch;
    aiApiKey?: string;
  },
): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  if (!body || typeof body !== "object") {
    return Response.json(
      { ok: false, error: "Request body must be a JSON object." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const raw = body as Record<string, unknown>;
  const cvPdfBase64 =
    typeof raw["cvPdfBase64"] === "string" && raw["cvPdfBase64"].trim()
      ? raw["cvPdfBase64"].trim()
      : undefined;
  const cvMimeType =
    typeof raw["cvMimeType"] === "string" && raw["cvMimeType"].trim()
      ? raw["cvMimeType"].trim()
      : "application/pdf";
  const cvFileName =
    typeof raw["cvFileName"] === "string" && raw["cvFileName"].trim()
      ? raw["cvFileName"].trim().slice(0, 120)
      : undefined;

  const message =
    typeof raw["message"] === "string"
      ? raw["message"]
      : typeof raw["text"] === "string"
        ? raw["text"]
        : "";

  if (!cvPdfBase64 && !message.trim()) {
    return Response.json(
      { ok: false, error: "A non-empty message string or CV file is required." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    return Response.json(
      { ok: false, error: `Message must be at most ${MAX_MESSAGE_LENGTH} characters.` },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const sessionId =
    typeof raw["sessionId"] === "string" && raw["sessionId"].trim()
      ? raw["sessionId"].trim()
      : crypto.randomUUID();
  const channel: "web" | "linq" = raw["channel"] === "linq" ? "linq" : "web";
  const phone =
    typeof raw["seekerPhone"] === "string" && raw["seekerPhone"].trim()
      ? raw["seekerPhone"].trim()
      : typeof raw["phone"] === "string" && raw["phone"].trim()
        ? raw["phone"].trim()
        : undefined;

  // Handle direct PDF/text CV upload inside /try or API clients
  if (cvPdfBase64 && !message.trim()) {
    const clientKey = await getClientRateKey(request);
    const pdfLimit = await checkRateLimit({
      namespace: "brain-pdf",
      key: clientKey,
      limit: 12,
      windowSeconds: 3600,
    });
    if (!pdfLimit.allowed) {
      return Response.json(
        {
          ok: false,
          error: "Too many CV uploads from this device. Please try again in an hour.",
        },
        {
          status: 429,
          headers: {
            "cache-control": "no-store",
            "retry-after": String(pdfLimit.retryAfterSeconds),
          },
        },
      );
    }

    await Promise.all([
      hydrateVouchStore(),
      hydrateBrainSession(sessionId, deps?.readJson),
      hydrateRedactedTurns(deps?.readJson),
    ]);

    const extracted = await extractCvFromBase64({
      base64Data: cvPdfBase64,
      mimeType: cvMimeType,
      ...(cvFileName ? { fileName: cvFileName } : {}),
      ...(deps?.aiApiKey ? { apiKey: deps.aiApiKey } : {}),
      ...(deps?.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
    });

    if (!extracted.ok) {
      if (extracted.needsPaste) {
        return Response.json(
          {
            ok: true,
            sessionId,
            cvExtracted: false,
            needsPaste: true,
            ...(extracted.aiError ? { aiError: extracted.aiError } : {}),
            replies: [extracted.error],
            simulation: channel !== "linq",
            privacyNotice:
              "Your raw PDF is discarded right after reading. Contact details remain private until a verified employee replies YES.",
          },
          { status: 200, headers: { "cache-control": "no-store" } },
        );
      }
      return Response.json(
        {
          ok: false,
          error: extracted.error,
          ...(extracted.aiError ? { aiError: extracted.aiError } : {}),
        },
        { status: 400, headers: { "cache-control": "no-store" } },
      );
    }

    const cvResultBase = await applyExtractedCvToSession({
      sessionId,
      ...(phone ? { seekerPhone: phone } : {}),
      channel,
      ...(extracted.fileName ? { fileName: extracted.fileName } : {}),
      summary: extracted.summary,
      skills: extracted.skills,
      schools: extracted.schools,
      employers: extracted.employers,
      ...(deps?.aiApiKey ? { aiApiKey: deps.aiApiKey } : {}),
      ...(deps?.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
    });
    const cvResult = await attachShareableFitCard(cvResultBase, {
      ...(deps?.writeJson ? { writeJson: deps.writeJson } : {}),
      ...(phone ? { seekerPhone: phone } : {}),
    });

    await Promise.all([
      persistVouchStore(),
      persistBrainSession(cvResult.sessionId, deps?.writeJson),
      persistRedactedTurns(deps?.writeJson),
    ]);

    const { realReferrerDispatch: _internalDispatch, ...publicResult } = cvResult;
    return Response.json(
      {
        ...publicResult,
        cvExtracted: true,
        extractionSource: extracted.source,
        ...(extracted.modelUsed ? { modelUsed: extracted.modelUsed } : {}),
        extractedSkills: extracted.skills,
      },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  const msgClientKey = await getClientRateKey(request);
  const msgLimit = await checkRateLimit({
    namespace: "brain-msg",
    key: msgClientKey,
    limit: 120,
    windowSeconds: 3600,
  });
  if (!msgLimit.allowed) {
    return Response.json(
      { ok: false, error: "Too many messages from this device. Please wait a bit and try again." },
      {
        status: 429,
        headers: {
          "cache-control": "no-store",
          "retry-after": String(msgLimit.retryAfterSeconds),
        },
      },
    );
  }

  const req: BrainRequest = {
    sessionId,
    message,
    role: raw["role"] === "referrer" ? "referrer" : "seeker",
    channel,
  };
  if (raw["locale"] === "pt-BR" || raw["locale"] === "es" || raw["locale"] === "en") {
    req.locale = raw["locale"];
  }
  if (typeof raw["messageId"] === "string") {
    req.messageId = raw["messageId"];
  }
  if (phone) {
    req.seekerPhone = phone;
  }

  const inlineUrl = extractFirstUrl(message);
  const [, , , jobMeta] = await Promise.all([
    hydrateVouchStore(),
    hydrateBrainSession(sessionId, deps?.readJson),
    hydrateRedactedTurns(deps?.readJson),
    inlineUrl
      ? resolveJobMetadataFromUrl(
          inlineUrl,
          deps?.fetchImpl ? { fetchImpl: deps.fetchImpl } : undefined,
        )
      : Promise.resolve<ResolvedJobMetadata>({}),
  ]);

  if (jobMeta.title) req.resolvedJobTitle = jobMeta.title;
  if (jobMeta.company) req.resolvedJobCompany = jobMeta.company;
  if (jobMeta.blocked) req.resolvedJobBlocked = true;
  if (jobMeta.notFound) req.resolvedJobUnreachable = true;

  const baseResult = processBrainMessage(req);
  const enrichedAI = await enrichBrainResponseWithAI(
    req,
    baseResult,
    deps?.aiApiKey || deps?.fetchImpl
      ? {
          ...(deps?.aiApiKey ? { apiKey: deps.aiApiKey } : {}),
          ...(deps?.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
        }
      : undefined,
  );
  const enriched = await attachShareableFitCard(enrichedAI, {
    ...(deps?.writeJson ? { writeJson: deps.writeJson } : {}),
    ...(phone ? { seekerPhone: phone } : {}),
  });
  const { realReferrerDispatch: _internalDispatch, ...publicResult } = enriched;

  await Promise.all([
    persistVouchStore(),
    persistBrainSession(enriched.sessionId, deps?.writeJson),
    persistRedactedTurns(deps?.writeJson),
  ]);

  return Response.json(publicResult, {
    status: 200,
    headers: { "cache-control": "no-store" },
  });
}

export const Route = createFileRoute("/api/brain")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => handleBrainPost(request),
    },
  },
});
