import { createFileRoute } from "@tanstack/react-router";
import {
  enrichBrainResponseWithAI,
  processBrainMessage,
  type BrainRequest,
} from "@/lib/vouch-engine";
import { hydrateVouchStore, persistVouchStore } from "@/lib/vouch-store";

const MAX_MESSAGE_LENGTH = 2000;

export async function handleBrainPost(request: Request): Promise<Response> {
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

  const req: BrainRequest = {
    message,
    role: raw["role"] === "referrer" ? "referrer" : "seeker",
    channel: raw["channel"] === "linq" ? "linq" : "web",
  };
  if (typeof raw["sessionId"] === "string") {
    req.sessionId = raw["sessionId"];
  }
  if (typeof raw["messageId"] === "string") {
    req.messageId = raw["messageId"];
  }

  await hydrateVouchStore();
  const baseResult = processBrainMessage(req);
  const enriched = await enrichBrainResponseWithAI(req, baseResult);
  const { realReferrerDispatch: _internalDispatch, ...publicResult } = enriched;
  await persistVouchStore();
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
