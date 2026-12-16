import { createFileRoute } from "@tanstack/react-router";
import { extractFirstUrl } from "@/lib/freetext-parser";
import { resolveJobMetadataFromUrl, type ResolvedJobMetadata } from "@/lib/job-resolver";
import type { readPersistentJson, writePersistentJson } from "@/lib/persistent-store";
import {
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
  const message =
    typeof raw["message"] === "string"
      ? raw["message"]
      : typeof raw["text"] === "string"
        ? raw["text"]
        : null;

  if (!message || !message.trim()) {
    return Response.json(
      { ok: false, error: "A non-empty message string is required." },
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

  const req: BrainRequest = {
    sessionId,
    message,
    role: raw["role"] === "referrer" ? "referrer" : "seeker",
    channel: raw["channel"] === "linq" ? "linq" : "web",
  };
  if (typeof raw["messageId"] === "string") {
    req.messageId = raw["messageId"];
  }
  const phone =
    typeof raw["seekerPhone"] === "string" && raw["seekerPhone"].trim()
      ? raw["seekerPhone"].trim()
      : typeof raw["phone"] === "string" && raw["phone"].trim()
        ? raw["phone"].trim()
        : undefined;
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

  const baseResult = processBrainMessage(req);
  const enriched = await enrichBrainResponseWithAI(req, baseResult);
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
  server: {
    handlers: {
      POST: async ({ request }) => handleBrainPost(request),
    },
  },
});
