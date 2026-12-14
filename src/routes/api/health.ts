import { createFileRoute } from "@tanstack/react-router";
import { hasServerEnv } from "@/lib/server-env";

export function handleHealthGet(): Response {
  return Response.json(
    {
      ok: true,
      service: "vouch",
      version: "0.2.0",
      status: "healthy",
      linqConfigured: hasServerEnv("LINQ_API_KEY") && hasServerEnv("LINQ_WEBHOOK_SECRET"),
      telemetryConfigured: hasServerEnv("MS_INGEST_KEY"),
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: { "cache-control": "no-store" },
    },
  );
}

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => handleHealthGet(),
    },
  },
});
