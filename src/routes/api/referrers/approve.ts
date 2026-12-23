import { createFileRoute } from "@tanstack/react-router";
import { sendLinqReply } from "@/lib/linq";
import { isTestRuntime } from "@/lib/persistent-store";
import { checkRateLimit, getClientRateKey } from "@/lib/rate-limit";
import { getServerEnv } from "@/lib/server-env";
import {
  approvePendingReferrer,
  deleteReferrerById,
  hydrateVouchStore,
  listPendingReferrers,
  persistVouchStore,
} from "@/lib/vouch-store";

export type AdminApproveDeps = {
  adminSecret?: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
  nowMs?: number;
};

function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = new TextEncoder().encode(a);
  const bBytes = new TextEncoder().encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

function extractProvidedSecret(request: Request): string {
  const auth = request.headers.get("authorization")?.trim() ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return request.headers.get("x-admin-secret")?.trim() ?? "";
}

async function authorizeAdmin(
  request: Request,
  deps?: AdminApproveDeps,
): Promise<{ ok: true } | { ok: false; response: Response }> {
  const clientKey = await getClientRateKey(request);
  const expected =
    deps?.adminSecret ?? getServerEnv("VOUCH_ADMIN_SECRET") ?? getServerEnv("LINQ_WEBHOOK_SECRET");

  if (!expected) {
    return {
      ok: false,
      response: Response.json(
        {
          ok: false,
          error:
            "Admin approval secret is not configured on the server (set VOUCH_ADMIN_SECRET or LINQ_WEBHOOK_SECRET).",
        },
        { status: 503, headers: { "cache-control": "no-store" } },
      ),
    };
  }

  const failCheck = await checkRateLimit({
    namespace: "admin-approve-rl",
    key: clientKey,
    limit: 30,
    windowSeconds: 900,
    ...(deps?.nowMs !== undefined ? { nowMs: deps.nowMs } : {}),
  });
  if (!failCheck.allowed) {
    return {
      ok: false,
      response: Response.json(
        { ok: false, error: "Too many admin requests. Please try again in 15 minutes." },
        {
          status: 429,
          headers: {
            "cache-control": "no-store",
            "retry-after": String(failCheck.retryAfterSeconds),
          },
        },
      ),
    };
  }

  const provided = extractProvidedSecret(request);
  if (!provided || !constantTimeEqual(provided, expected)) {
    return {
      ok: false,
      response: Response.json(
        { ok: false, error: "Unauthorized. Valid admin secret required." },
        { status: 401, headers: { "cache-control": "no-store" } },
      ),
    };
  }

  return { ok: true };
}

export async function handleReferrersApproveGet(
  request: Request,
  deps?: AdminApproveDeps,
): Promise<Response> {
  const auth = await authorizeAdmin(request, deps);
  if (!auth.ok) return auth.response;

  await hydrateVouchStore();
  const pending = listPendingReferrers();
  return Response.json(
    {
      ok: true,
      count: pending.length,
      pending,
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export async function handleReferrersApprovePost(
  request: Request,
  deps?: AdminApproveDeps,
): Promise<Response> {
  const auth = await authorizeAdmin(request, deps);
  if (!auth.ok) return auth.response;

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
  const referrerId = typeof raw["referrerId"] === "string" ? raw["referrerId"].trim() : "";
  const action: "approve" | "reject" = raw["action"] === "reject" ? "reject" : "approve";

  if (!referrerId) {
    return Response.json(
      { ok: false, error: "referrerId is required." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  await hydrateVouchStore();

  if (action === "reject") {
    const deleted = deleteReferrerById(referrerId);
    if (!deleted) {
      return Response.json(
        { ok: false, error: "Referrer registration not found." },
        { status: 404, headers: { "cache-control": "no-store" } },
      );
    }
    await persistVouchStore();
    return Response.json(
      { ok: true, action: "reject", deleted: true, referrerId },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  const approved = approvePendingReferrer(referrerId, deps?.nowMs);
  if (!approved) {
    return Response.json(
      { ok: false, error: "Referrer registration not found." },
      { status: 404, headers: { "cache-control": "no-store" } },
    );
  }

  await persistVouchStore();

  let notified = false;
  const apiKey = deps?.apiKey ?? (isTestRuntime() ? undefined : getServerEnv("LINQ_API_KEY"));
  if (apiKey && approved.phone) {
    const sms = await sendLinqReply({
      apiKey,
      toHandle: approved.phone,
      text: `Hi ${approved.name}! Your Vouch insider profile for ${approved.company} is now verified and live on /companies. Reply QUEUE to check waiting candidates or DEMO to try a sample card — we'll also text you automatically whenever a matching candidate applies.`,
      idempotencyKey: `approve-${approved.id}`,
      ...(deps?.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
    });
    notified = sms.ok;
  }

  return Response.json(
    {
      ok: true,
      action: "approve",
      approved: true,
      notified,
      referrer: {
        id: approved.id,
        name: approved.name,
        company: approved.company,
        verificationMethod: approved.verificationMethod,
        verified: true,
      },
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/referrers/approve")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ request }) => handleReferrersApproveGet(request),
      POST: async ({ request }) => handleReferrersApprovePost(request),
    },
  },
});
