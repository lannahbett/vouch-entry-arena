import { createFileRoute } from "@tanstack/react-router";
import { verifyReferrerWorkEmail } from "@/lib/vouch-store";

export async function handleReferrerVerifyPost(
  request: Request,
  nowMs?: number,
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
  const referrerId = typeof raw["referrerId"] === "string" ? raw["referrerId"] : "";
  const code = typeof raw["code"] === "string" ? raw["code"] : "";

  if (!referrerId.trim() || !code.trim()) {
    return Response.json(
      { ok: false, error: "referrerId and verification code are required." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const verified = verifyReferrerWorkEmail(referrerId, code, nowMs);
  if (!verified.ok) {
    return Response.json(
      { ok: false, error: verified.error },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  return Response.json(
    {
      ok: true,
      verified: true,
      referrerId: verified.referrer.id,
      company: verified.referrer.company,
      companyDomain: verified.referrer.companyDomain,
      monthlyLimit: verified.referrer.monthlyLimit,
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/referrers/verify")({
  server: {
    handlers: {
      POST: async ({ request }) => handleReferrerVerifyPost(request),
    },
  },
});
