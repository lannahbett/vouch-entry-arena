import { createFileRoute } from "@tanstack/react-router";
import { getConsentHandoffByToken, hydrateVouchStore } from "@/lib/vouch-store";

export async function handleReferralHandoffGet(request: Request): Promise<Response> {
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
  server: {
    handlers: {
      GET: async ({ request }) => handleReferralHandoffGet(request),
    },
  },
});
