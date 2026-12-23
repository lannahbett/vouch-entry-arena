import { createFileRoute } from "@tanstack/react-router";
import { getServerEnv } from "@/lib/server-env";
import {
  hydrateVouchStore,
  normalizeCountryCode,
  persistVouchStore,
  recordSiteVisit,
} from "@/lib/vouch-store";

const BOT_USER_AGENT_RE =
  /\b(bot|crawler|spider|slurp|curl|wget|python-requests|python-urllib|axios|node-fetch|undici|headless|playwright|puppeteer|lighthouse|pagespeed|uptime|pingdom|datadog|monitoring|statuscake|facebookexternalhit|slackbot|discordbot|whatsapp|telegrambot|twitterbot|linkedinbot|embedly|preview|ahrefs|semrush|mj12bot|bingpreview|googleother)\b/i;

export function isBotUserAgent(ua: string | null | undefined): boolean {
  const clean = (ua ?? "").trim();
  if (!clean) return true;
  return BOT_USER_AGENT_RE.test(clean);
}

async function computeDailyVisitorHash(seed: string, dayKey: string): Promise<string> {
  const salt =
    getServerEnv("VOUCH_TOKEN_SECRET") ??
    getServerEnv("LINQ_WEBHOOK_SECRET") ??
    "vouch-visit-salt-v1";
  const payload = `${salt}:${dayKey}:${seed}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `v_${hex.slice(0, 20)}`;
}

export async function handleVisitPost(
  request: Request,
  deps?: { nowMs?: number },
): Promise<Response> {
  const ua = request.headers.get("user-agent");
  if (isBotUserAgent(ua)) {
    return Response.json(
      { ok: true, ignored: true, reason: "bot" },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  let clientVisitorId = "";
  let source = "";
  try {
    const raw = (await request.json()) as Record<string, unknown>;
    if (raw && typeof raw === "object") {
      if (typeof raw["visitorId"] === "string") {
        clientVisitorId = raw["visitorId"].trim().slice(0, 80);
      }
      if (typeof raw["source"] === "string") {
        source = raw["source"].trim().slice(0, 32);
      }
    }
  } catch {
    // Empty or non-JSON body is allowed
  }

  const cfCountry =
    request.headers.get("cf-ipcountry") ??
    request.headers.get("x-vercel-ip-country") ??
    request.headers.get("x-country-code");
  const countryCode = normalizeCountryCode(cfCountry);

  const ipHint =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "";
  const seed = clientVisitorId || `${ipHint}|${ua ?? ""}`;
  const dayKey = new Date(deps?.nowMs ?? Date.now()).toISOString().slice(0, 10);
  const visitorKey = await computeDailyVisitorHash(seed, dayKey);

  await hydrateVouchStore();
  const result = recordSiteVisit({ visitorKey, countryCode, source });
  if (result.counted) {
    await persistVouchStore();
  }

  return Response.json(
    {
      ok: true,
      counted: result.counted,
      visitors: result.analytics,
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/visit")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => handleVisitPost(request),
    },
  },
});
