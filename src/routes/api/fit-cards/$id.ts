import { createFileRoute } from "@tanstack/react-router";
import { getShareableFitCard, recordFitCardAction, type FitCardActionKind } from "@/lib/fit-cards";
import type { readPersistentJson, writePersistentJson } from "@/lib/persistent-store";
import { checkRateLimit, getClientRateKey } from "@/lib/rate-limit";

export async function handleFitCardGet(
  id: string,
  deps?: { readJson?: typeof readPersistentJson },
): Promise<Response> {
  const card = await getShareableFitCard(id, deps);
  if (!card) {
    return Response.json(
      { ok: false, error: "Fit Card not found." },
      { status: 404, headers: { "cache-control": "no-store" } },
    );
  }
  return Response.json(
    { ok: true, card },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export async function handleFitCardActionPost(
  id: string,
  request: Request,
  deps?: {
    readJson?: typeof readPersistentJson;
    writeJson?: typeof writePersistentJson;
    nowMs?: number;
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

  const rawAction = String((body as Record<string, unknown>)["action"] ?? "")
    .trim()
    .toUpperCase();
  if (rawAction !== "FLAG" && rawAction !== "YES") {
    return Response.json(
      { ok: false, error: 'Action must be "FLAG" or "YES".' },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const clientKey = await getClientRateKey(request);
  const rl = await checkRateLimit({
    namespace: "fitcard-action",
    key: `${id.trim()}:${clientKey}`,
    limit: 3,
    windowSeconds: 3600,
    ...(deps?.nowMs !== undefined ? { nowMs: deps.nowMs } : {}),
  });
  if (!rl.allowed) {
    return Response.json(
      { ok: false, error: "Your response for this Fit Card was already recorded." },
      {
        status: 429,
        headers: { "cache-control": "no-store", "retry-after": String(rl.retryAfterSeconds) },
      },
    );
  }

  const result = await recordFitCardAction(id, rawAction as FitCardActionKind, deps);
  if (!result) {
    return Response.json(
      { ok: false, error: "Fit Card not found." },
      { status: 404, headers: { "cache-control": "no-store" } },
    );
  }

  return Response.json(result, {
    status: 200,
    headers: { "cache-control": "no-store" },
  });
}

export const Route = createFileRoute("/api/fit-cards/$id")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ params }) => handleFitCardGet(params.id),
      POST: async ({ params, request }) => handleFitCardActionPost(params.id, request),
    },
  },
});
