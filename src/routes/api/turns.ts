import { createFileRoute } from "@tanstack/react-router";
import type { readPersistentJson } from "@/lib/persistent-store";
import { getRedactedTurns, hydrateRedactedTurns } from "@/lib/vouch-engine";

export async function handleTurnsGet(deps?: {
  readJson?: typeof readPersistentJson;
}): Promise<Response> {
  await hydrateRedactedTurns(deps?.readJson);
  const payload = getRedactedTurns(5);
  return Response.json(
    {
      ok: true,
      redacted: payload.redacted,
      source: payload.source,
      count: payload.turns.length,
      turns: payload.turns,
    },
    {
      status: 200,
      headers: { "cache-control": "no-store" },
    },
  );
}

export const Route = createFileRoute("/api/turns")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => handleTurnsGet(),
    },
  },
});
