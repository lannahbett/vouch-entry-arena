import { createFileRoute } from "@tanstack/react-router";
import { getPersistenceMode } from "@/lib/persistent-store";
import { hasServerEnv } from "@/lib/server-env";

export function handleHealthGet(): Response {
  return Response.json(
    {
      ok: true,
      service: "vouch",
      version: "0.7.2",
      status: "healthy",
      linqConfigured: hasServerEnv("LINQ_API_KEY") && hasServerEnv("LINQ_WEBHOOK_SECRET"),
      telemetryConfigured: hasServerEnv("MS_INGEST_KEY"),
      emailConfigured: hasServerEnv("BREVO_API_KEY") || hasServerEnv("RESEND_API_KEY"),
      aiConfigured: hasServerEnv("GEMINI_API_KEY"),
      stripeConfigured:
        hasServerEnv("STRIPE_WEBHOOK_SECRET") || hasServerEnv("STRIPE_PRO_PAYMENT_LINK"),
      persistentStore: getPersistenceMode(),
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: { "cache-control": "no-store" },
    },
  );
}

export const Route = createFileRoute("/api/health")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => handleHealthGet(),
    },
  },
});
