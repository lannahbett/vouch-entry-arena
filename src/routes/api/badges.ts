import { createFileRoute } from "@tanstack/react-router";
import { getConnectorLeaderboard, hydrateVouchStore } from "@/lib/vouch-store";

export async function handleBadgesGet(): Promise<Response> {
  await hydrateVouchStore();
  const live = getConnectorLeaderboard(20);

  if (live.length > 0) {
    return Response.json(
      {
        ok: true,
        source: "live",
        redacted: true,
        count: live.length,
        leaderboard: live,
      },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  return Response.json(
    {
      ok: true,
      source: "sample",
      redacted: true,
      count: 0,
      leaderboard: [],
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/badges")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => handleBadgesGet(),
    },
  },
});
