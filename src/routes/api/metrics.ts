import { createFileRoute } from "@tanstack/react-router";
import { getPitchMetrics } from "@/lib/vouch-store";

export function handleMetricsGet(): Response {
  return Response.json(
    {
      ok: true,
      privacySafe: true,
      metrics: getPitchMetrics(),
      timestamp: new Date().toISOString(),
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/metrics")({
  server: {
    handlers: {
      GET: async () => handleMetricsGet(),
    },
  },
});
