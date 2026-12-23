import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, getClientRateKey } from "@/lib/rate-limit";
import { getRecruiterSummaryByToken, hydrateVouchStore } from "@/lib/vouch-store";

export async function handleReferralSummaryGet(request: Request): Promise<Response> {
  const clientKey = await getClientRateKey(request);
  const rl = await checkRateLimit({
    namespace: "referral-token",
    key: clientKey,
    limit: 30,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return Response.json(
      { ok: false, error: "Too many summary lookups. Please try again in a minute." },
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
  const summary = getRecruiterSummaryByToken(token);
  if (!summary) {
    return Response.json(
      { ok: false, error: "Recruiter summary link not found." },
      { status: 404, headers: { "cache-control": "no-store" } },
    );
  }
  return Response.json(
    {
      ok: true,
      summary,
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/referrals/summary")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ request }) => handleReferralSummaryGet(request),
    },
  },
});
