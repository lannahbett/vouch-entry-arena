import { createFileRoute } from "@tanstack/react-router";

export function handleHealthGet(): Response {
  return Response.json(
    {
      ok: true,
      service: "vouch",
      version: "0.1.0",
      status: "healthy",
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
