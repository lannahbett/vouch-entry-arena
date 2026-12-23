import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, getClientRateKey } from "@/lib/rate-limit";
import { redactText } from "@/lib/vouch-engine";
import {
  getUserFeedbackList,
  hydrateVouchStore,
  persistVouchStore,
  recordUserFeedback,
} from "@/lib/vouch-store";

export async function handleFeedbackGet(): Promise<Response> {
  await hydrateVouchStore();
  const items = getUserFeedbackList(20).map((f) => ({
    id: f.id,
    role: f.role,
    message: redactText(f.message),
    ...(f.rating !== undefined ? { rating: f.rating } : {}),
    ...(f.page ? { page: f.page } : {}),
    createdAt: new Date(f.createdAt).toISOString(),
  }));
  return Response.json(
    {
      ok: true,
      redacted: true,
      count: items.length,
      feedback: items,
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export async function handleFeedbackPost(request: Request): Promise<Response> {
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
  const message = typeof raw["message"] === "string" ? raw["message"].trim() : "";
  if (message.length < 3) {
    return Response.json(
      { ok: false, error: "Please write at least a few words of feedback." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }
  if (message.length > 1000) {
    return Response.json(
      { ok: false, error: "Feedback must be 1,000 characters or fewer." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const clientKey = await getClientRateKey(request);
  const rl = await checkRateLimit({
    namespace: "feedback",
    key: clientKey,
    limit: 15,
    windowSeconds: 3600,
  });
  if (!rl.allowed) {
    return Response.json(
      { ok: false, error: "Too many feedback submissions. Please try again later." },
      {
        status: 429,
        headers: { "cache-control": "no-store", "retry-after": String(rl.retryAfterSeconds) },
      },
    );
  }

  const roleVal = raw["role"];
  const role: "seeker" | "referrer" | "recruiter" | "visitor" =
    roleVal === "seeker" || roleVal === "referrer" || roleVal === "recruiter" ? roleVal : "visitor";
  const ratingVal = raw["rating"];
  const rating =
    typeof ratingVal === "number" && ratingVal >= 1 && ratingVal <= 5
      ? Math.round(ratingVal)
      : undefined;
  const page = typeof raw["page"] === "string" ? raw["page"] : undefined;

  await hydrateVouchStore();
  const saved = recordUserFeedback({
    message,
    role,
    ...(rating !== undefined ? { rating } : {}),
    ...(page ? { page } : {}),
  });
  await persistVouchStore();

  return Response.json(
    {
      ok: true,
      id: saved.id,
      role: saved.role,
    },
    { status: 201, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/feedback")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => handleFeedbackGet(),
      POST: async ({ request }) => handleFeedbackPost(request),
    },
  },
});
