import { createFileRoute } from "@tanstack/react-router";
import { getRecruiterSummaryByToken } from "@/lib/vouch-store";

export function handleReferralSummaryGet(request: Request): Response {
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
