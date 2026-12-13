import { createFileRoute } from "@tanstack/react-router";
import { getRedactedTurns } from "@/lib/vouch-engine";

export function handleTurnsGet(): Response {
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
  server: {
    handlers: {
      GET: async () => handleTurnsGet(),
    },
  },
});
