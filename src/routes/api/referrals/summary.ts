import { createFileRoute } from "@tanstack/react-router";
import { getRecruiterSummaryByToken, hydrateVouchStore } from "@/lib/vouch-store";

export async function handleReferralSummaryGet(request: Request): Promise<Response> {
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
  server: {
    handlers: {
      GET: async ({ request }) => handleReferralSummaryGet(request),
    },
  },
});
