import { createFileRoute } from "@tanstack/react-router";
import { sendLinqReply } from "@/lib/linq";
import { isTestRuntime } from "@/lib/persistent-store";
import { getServerEnv } from "@/lib/server-env";
import {
  grantProFitCredits,
  hydrateVouchStore,
  persistVouchStore,
  recordPaidFoundingPartner,
} from "@/lib/vouch-store";

const STRIPE_REPLAY_WINDOW_SEC = 300;

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function computeStripeWebhookSignature(
  secret: string,
  timestampSec: string,
  rawBody: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuf = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestampSec}.${rawBody}`),
  );
  const hex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `t=${timestampSec},v1=${hex}`;
}

export async function verifyStripeWebhookSignature(params: {
  secret: string;
  header: string | null;
  rawBody: string;
  nowMs?: number;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { secret, header, rawBody, nowMs = Date.now() } = params;
  if (!header) return { ok: false, reason: "Missing stripe-signature header." };

  const parts = header.split(",").map((p) => p.trim());
  let timestamp = "";
  const signatures: string[] = [];
  for (const p of parts) {
    if (p.startsWith("t=")) timestamp = p.slice(2);
    if (p.startsWith("v1=")) signatures.push(p.slice(3).toLowerCase());
  }

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || tsNum <= 0 || signatures.length === 0) {
    return { ok: false, reason: "Malformed stripe-signature header." };
  }

  const ageSec = Math.abs(Math.floor(nowMs / 1000) - tsNum);
  if (ageSec > STRIPE_REPLAY_WINDOW_SEC) {
    return { ok: false, reason: "Stripe webhook timestamp outside replay tolerance." };
  }

  const expectedHeader = await computeStripeWebhookSignature(secret, timestamp, rawBody);
  const expectedHex = expectedHeader.split("v1=")[1] ?? "";
  const valid = signatures.some((sig) => timingSafeEqualHex(sig, expectedHex));
  if (!valid) {
    return { ok: false, reason: "Stripe webhook signature mismatch." };
  }
  return { ok: true };
}

export async function handleStripeWebhookPost(
  request: Request,
  deps?: {
    webhookSecret?: string;
    linqApiKey?: string;
    fetchImpl?: typeof fetch;
    nowMs?: number;
  },
): Promise<Response> {
  const inTest = isTestRuntime();
  const webhookSecret =
    deps?.webhookSecret ?? (inTest ? undefined : getServerEnv("STRIPE_WEBHOOK_SECRET"));
  if (!webhookSecret) {
    return Response.json(
      { ok: false, error: "Stripe webhook secret is not configured." },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  const rawBody = await request.text();
  const sigCheck = await verifyStripeWebhookSignature({
    secret: webhookSecret,
    header: request.headers.get("stripe-signature"),
    rawBody,
    ...(deps?.nowMs !== undefined ? { nowMs: deps.nowMs } : {}),
  });

  if (!sigCheck.ok) {
    return Response.json(
      { ok: false, error: sigCheck.reason },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const eventType = typeof event["type"] === "string" ? event["type"] : "";
  if (eventType !== "checkout.session.completed") {
    return Response.json(
      { ok: true, ignored: true, eventType },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  const data = event["data"] as Record<string, unknown> | undefined;
  const session = data?.["object"] as Record<string, unknown> | undefined;
  if (!session || typeof session !== "object") {
    return Response.json(
      { ok: false, error: "Missing Stripe checkout session object." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const stripeSessionId =
    typeof session["id"] === "string" && session["id"].trim()
      ? session["id"].trim()
      : crypto.randomUUID();
  const metadata = (session["metadata"] as Record<string, unknown> | undefined) ?? {};
  const customerDetails =
    (session["customer_details"] as Record<string, unknown> | undefined) ?? {};
  const amountTotal = typeof session["amount_total"] === "number" ? session["amount_total"] : 0;
  const productTag = typeof metadata["product"] === "string" ? metadata["product"] : "";

  await hydrateVouchStore();

  // $49 Founding Partner Pilot checkout
  if (productTag === "founding_partner" || amountTotal >= 4900) {
    const companyName =
      typeof metadata["company"] === "string" && metadata["company"].trim()
        ? metadata["company"].trim()
        : typeof customerDetails["name"] === "string"
          ? customerDetails["name"].trim()
          : "Founding Partner";
    const recorded = recordPaidFoundingPartner({
      companyName,
      stripeSessionId,
      ...(deps?.nowMs !== undefined ? { nowMs: deps.nowMs } : {}),
    });
    await persistVouchStore();
    return Response.json(
      {
        ok: true,
        product: "founding_partner",
        recorded: recorded.recorded,
        companyName: recorded.partner.companyName,
      },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  // $5 Vouch Pro Fit Pack (5 jobs entitlement)
  const rawKey =
    (typeof session["client_reference_id"] === "string" && session["client_reference_id"].trim()) ||
    (typeof metadata["vouch_key"] === "string" && metadata["vouch_key"].trim()) ||
    (typeof customerDetails["phone"] === "string" && customerDetails["phone"].trim()) ||
    "";

  if (!rawKey) {
    return Response.json(
      { ok: false, error: "Missing client_reference_id or customer phone to unlock Pro credits." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const grant = grantProFitCredits({
    key: rawKey,
    credits: 5,
    stripeSessionId,
    ...(deps?.nowMs !== undefined ? { nowMs: deps.nowMs } : {}),
  });

  if (!grant) {
    return Response.json(
      { ok: false, error: "Could not grant Pro Fit Pack credits." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  await persistVouchStore();

  // Notify seeker over Linq when a phone number is present and LINQ_API_KEY is configured
  let notified = false;
  const linqApiKey = deps?.linqApiKey ?? (inTest ? undefined : getServerEnv("LINQ_API_KEY"));
  if (grant.granted && linqApiKey && grant.record.key.startsWith("+")) {
    const sendRes = await sendLinqReply({
      apiKey: linqApiKey,
      toHandle: grant.record.key,
      text: `Payment confirmed! 🎉 Your Vouch Pro Fit Pack is active with ${grant.record.creditsRemaining} full AI fit reports & CV rewrites ready. Send any job link or reply TIPS to use one.`,
      idempotencyKey: `stripe-${stripeSessionId}`,
      ...(deps?.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
    });
    notified = sendRes.ok;
  }

  return Response.json(
    {
      ok: true,
      product: "pro_fit_pack",
      granted: grant.granted,
      creditsRemaining: grant.record.creditsRemaining,
      notified,
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/webhooks/stripe")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => handleStripeWebhookPost(request),
    },
  },
});
