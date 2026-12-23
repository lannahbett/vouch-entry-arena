import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, getClientRateKey } from "@/lib/rate-limit";
import { getConsentHandoffByToken, hydrateVouchStore } from "@/lib/vouch-store";

export async function handleReferralHandoffGet(request: Request): Promise<Response> {
  const clientKey = await getClientRateKey(request);
  const rl = await checkRateLimit({
    namespace: "referral-token",
    key: clientKey,
    limit: 30,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return Response.json(
      { ok: false, error: "Too many handoff lookups. Please try again in a minute." },
      {
        status: 429,
        headers: {
          "cache-control": "no-store",
          "retry-after": String(rl.retryAfterSeconds),
        },
      },
    );
  }

  await hydrateVouchStore();
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const handoff = getConsentHandoffByToken(token);
  if (!handoff) {
    return Response.json(
      {
        ok: false,
        error: "Handoff link not found or not unlocked by YES consent.",
      },
      { status: 404, headers: { "cache-control": "no-store" } },
    );
  }
  return Response.json(
    {
      ok: true,
      consentApproved: true,
      candidate: handoff,
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/referrals/handoff")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ request }) => handleReferralHandoffGet(request),
    },
  },
});
