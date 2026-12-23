import { createFileRoute } from "@tanstack/react-router";
import { getPitchMetrics, hydrateVouchStore } from "@/lib/vouch-store";

export async function handleMetricsGet(): Promise<Response> {
  await hydrateVouchStore();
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
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => handleMetricsGet(),
    },
  },
});
