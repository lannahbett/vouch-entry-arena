import { beforeEach, describe, expect, it } from "vitest";
import {
  computeStandardWebhookSignature,
  parseLinqWebhookPayload,
  verifyLinqWebhookSignature,
} from "@/lib/linq";
import { hashSenderId } from "@/lib/telemetry";
import { resetEngineStateForTests } from "@/lib/vouch-engine";
import { handleTurnsGet } from "@/routes/api/turns";
import { handleLinqWebhookGet, handleLinqWebhookPost } from "@/routes/api/webhooks/linq";

// Base64 of "vouch-test-webhook-secret-32byte"
const TEST_WHSEC = "whsec_dm91Y2gtdGVzdC13ZWJob29rLXNlY3JldC0zMmJ5dGU=";
const TEST_API_KEY = "linq_test_api_key_placeholder";
const TEST_MS_KEY = "ms_test_ingest_key_placeholder";
const FIXED_NOW_MS = 1_797_250_000_000;
const FIXED_TS = String(Math.floor(FIXED_NOW_MS / 1000));

function makeInboundV2026Payload(overrides?: {
  eventId?: string;
  eventType?: string;
  chatId?: string;
  sender?: string;
  text?: string;
  isMe?: boolean;
}) {
  return {
    api_version: "v3",
    webhook_version: "2026-02-03",
    event_type: overrides?.eventType ?? "message.received",
    event_id: overrides?.eventId ?? "evt-1001",
    created_at: "2026-12-14T11:00:00Z",
    data: {
      chat: { id: overrides?.chatId ?? "chat-abc-123", is_group: false },
      id: "msg-1001",
      direction: overrides?.isMe ? "outbound" : "inbound",
      sender_handle: {
        handle: overrides?.sender ?? "+12025559876",
        is_me: overrides?.isMe ?? false,
        service: "iMessage",
      },
      parts: [{ type: "text", value: overrides?.text ?? "START" }],
    },
  };
}

async function makeSignedRequest(
  payload: unknown,
  opts?: {
    secret?: string;
    webhookId?: string;
    timestamp?: string;
    signatureOverride?: string;
  },
): Promise<Request> {
  const rawBody = typeof payload === "string" ? payload : JSON.stringify(payload);
  const webhookId = opts?.webhookId ?? "msg_evt_1";
  const timestamp = opts?.timestamp ?? FIXED_TS;
  const sig =
    opts?.signatureOverride ??
    (await computeStandardWebhookSignature(
      opts?.secret ?? TEST_WHSEC,
      webhookId,
      timestamp,
      rawBody,
    ));

  return new Request("https://vouch-entry-arena.lovable.app/api/webhooks/linq", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "webhook-id": webhookId,
      "webhook-timestamp": timestamp,
      "webhook-signature": sig,
    },
    body: rawBody,
  });
}

describe("Linq v0.2 webhook verification, real texts, and telemetry", () => {
  beforeEach(() => {
    resetEngineStateForTests();
  });

  it("GET /api/webhooks/linq returns readiness booleans without leaking secrets", async () => {
    const res = handleLinqWebhookGet();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      endpoint: string;
      configured: Record<string, boolean>;
    };
    expect(body.ok).toBe(true);
    expect(body.endpoint).toBe("/api/webhooks/linq");
    expect(typeof body.configured["webhookSecret"]).toBe("boolean");
  });

  it("verifies Standard Webhooks signatures and enforces the 300-second replay guard", async () => {
    const body = JSON.stringify(makeInboundV2026Payload());
    const validSig = await computeStandardWebhookSignature(TEST_WHSEC, "wh_1", FIXED_TS, body);

    // Valid signature (including rotated multi-signature header)
    const okHeaders = new Headers({
      "webhook-id": "wh_1",
      "webhook-timestamp": FIXED_TS,
      "webhook-signature": `v1,invalidbase64== ${validSig}`,
    });
    const okRes = await verifyLinqWebhookSignature(TEST_WHSEC, body, okHeaders, FIXED_NOW_MS);
    expect(okRes.ok).toBe(true);

    // Expired timestamp (> 300s old) rejected
    const expiredTs = String(Math.floor(FIXED_NOW_MS / 1000) - 301);
    const expiredSig = await computeStandardWebhookSignature(TEST_WHSEC, "wh_2", expiredTs, body);
    const expiredHeaders = new Headers({
      "webhook-id": "wh_2",
      "webhook-timestamp": expiredTs,
      "webhook-signature": expiredSig,
    });
    const expiredRes = await verifyLinqWebhookSignature(
      TEST_WHSEC,
      body,
      expiredHeaders,
      FIXED_NOW_MS,
    );
    expect(expiredRes.ok).toBe(false);

    // Tampered body rejected
    const tamperedRes = await verifyLinqWebhookSignature(
      TEST_WHSEC,
      `${body} `,
      okHeaders,
      FIXED_NOW_MS,
    );
    expect(tamperedRes.ok).toBe(false);
  });

  it("rejects unsigned, bad-signature, or unconfigured webhook requests", async () => {
    const reqNoSecret = await makeSignedRequest(makeInboundV2026Payload());
    const res503 = await handleLinqWebhookPost(reqNoSecret, { webhookSecret: "" });
    expect(res503.status).toBe(503);

    const badSigReq = await makeSignedRequest(makeInboundV2026Payload(), {
      signatureOverride: "v1,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
    });
    const res401 = await handleLinqWebhookPost(badSigReq, {
      webhookSecret: TEST_WHSEC,
      nowMs: FIXED_NOW_MS,
    });
    expect(res401.status).toBe(401);
  });

  it("processes a full inbound Linq conversation, sends replies, reports HMAC telemetry, and redacts /api/turns", async () => {
    const fetchCalls: { url: string; init?: RequestInit }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      fetchCalls.push({ url, ...(init ? { init } : {}) });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const deps = {
      webhookSecret: TEST_WHSEC,
      apiKey: TEST_API_KEY,
      msIngestKey: TEST_MS_KEY,
      msProjectId: "vouch-a1105d",
      fetchImpl: mockFetch,
      nowMs: FIXED_NOW_MS,
    };

    // 1. START
    const r1 = await handleLinqWebhookPost(
      await makeSignedRequest(makeInboundV2026Payload({ eventId: "e1", text: "START" })),
      deps,
    );
    expect(r1.status).toBe(200);
    const b1 = (await r1.json()) as {
      ok: boolean;
      stage: string;
      repliedCount: number;
      telemetrySent: boolean;
    };
    expect(b1.stage).toBe("onboarding");
    expect(b1.repliedCount).toBe(1);
    expect(b1.telemetrySent).toBe(true);

    // 2. Onboarding (stored against hashed phone number session)
    const r2 = await handleLinqWebhookPost(
      await makeSignedRequest(
        makeInboundV2026Payload({ eventId: "e2", text: "Sara, LUMS, Careem" }),
      ),
      deps,
    );
    expect(((await r2.json()) as { stage: string }).stage).toBe("awaiting_job");

    // 3. LinkedIn URL without company triggers paste fallback cleanly
    const rLinkedIn = await handleLinqWebhookPost(
      await makeSignedRequest(
        makeInboundV2026Payload({
          eventId: "e3",
          text: "https://www.linkedin.com/jobs/view/4123456789",
        }),
      ),
      deps,
    );
    expect(((await rLinkedIn.json()) as { stage: string }).stage).toBe("awaiting_paste");

    // 4. Pasted job description matches LUMS referrer at Acme
    const rPaste = await handleLinqWebhookPost(
      await makeSignedRequest(
        makeInboundV2026Payload({
          eventId: "e4",
          text: "Product Designer at Acme — Figma and UX research",
        }),
      ),
      deps,
    );
    expect(((await rPaste.json()) as { stage: string }).stage).toBe("awaiting_ask");

    // 5. ASK sends referral request with clean real-text wording (no simulator hint)
    const rAsk = await handleLinqWebhookPost(
      await makeSignedRequest(makeInboundV2026Payload({ eventId: "e5", text: "ASK" })),
      deps,
    );
    expect(((await rAsk.json()) as { stage: string }).stage).toBe("sent");

    // Verify Linq Partner API v3 outbound call shape
    const linqCalls = fetchCalls.filter((c) =>
      c.url.startsWith("https://api.linqapp.com/api/partner/v3/chats/chat-abc-123/messages"),
    );
    expect(linqCalls.length).toBeGreaterThanOrEqual(5);
    const lastLinqBody = String(linqCalls.at(-1)?.init?.body ?? "");
    expect(lastLinqBody).toContain("idempotency_key");
    expect(lastLinqBody).not.toContain("In this simulation");

    // Verify Merry Shipmas telemetry call shape and HMAC format
    const telemetryCalls = fetchCalls.filter(
      (c) => c.url === "https://app.merryshipmas.com/api/v1/public/users",
    );
    expect(telemetryCalls.length).toBeGreaterThanOrEqual(1);
    const expectedHash = await hashSenderId("+12025559876", TEST_MS_KEY);
    expect(expectedHash).toMatch(/^u_[0-9a-f]{24}$/);
    const teleHeaders = telemetryCalls[0]?.init?.headers as Record<string, string>;
    expect(teleHeaders["X-MS-Ingest-Key"]).toBe(TEST_MS_KEY);
    const teleBody = JSON.parse(String(telemetryCalls[0]?.init?.body)) as {
      project_id: string;
      channel: string;
      hashed_person_id: string;
    };
    expect(teleBody).toEqual({
      project_id: "vouch-a1105d",
      channel: "linq",
      hashed_person_id: expectedHash,
    });

    // Verify GET /api/turns leaks ZERO raw phone numbers or seeker names
    const turnsBody = (await (await handleTurnsGet()).json()) as { turns: { text: string }[] };
    const serialized = JSON.stringify(turnsBody);
    expect(serialized).not.toContain("+12025559876");
    expect(serialized).not.toContain("2025559876");
    expect(serialized).not.toContain("Sara");
  });

  it("parses legacy 2025-01-01 Linq payloads, ignores outbound events, deduplicates retries, and honors STOP", async () => {
    const legacy = parseLinqWebhookPayload({
      api_version: "v3",
      webhook_version: "2025-01-01",
      event_type: "message.received",
      event_id: "legacy-1",
      data: {
        chat_id: "chat-legacy-1",
        from: "+14155550100",
        is_from_me: false,
        message: {
          id: "m-legacy-1",
          parts: [{ type: "text", value: "START" }],
        },
      },
    });
    expect(legacy).toMatchObject({
      eventType: "message.received",
      eventId: "legacy-1",
      chatId: "chat-legacy-1",
      senderHandle: "+14155550100",
      isFromMe: false,
      text: "START",
    });

    let outboundCount = 0;
    const mockFetch: typeof fetch = async (input) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("api.linqapp.com")) outboundCount++;
      return new Response("{}", { status: 200 });
    };
    const deps = {
      webhookSecret: TEST_WHSEC,
      apiKey: TEST_API_KEY,
      fetchImpl: mockFetch,
      nowMs: FIXED_NOW_MS,
    };

    // Outbound message.sent ignored (no reply loop!)
    const sentRes = await handleLinqWebhookPost(
      await makeSignedRequest(
        makeInboundV2026Payload({ eventId: "out-1", eventType: "message.sent", isMe: true }),
      ),
      deps,
    );
    expect(((await sentRes.json()) as { ignored: boolean }).ignored).toBe(true);
    expect(outboundCount).toBe(0);

    // Duplicate event_id only sends once
    const first = await handleLinqWebhookPost(
      await makeSignedRequest(makeInboundV2026Payload({ eventId: "dup-99", text: "START" })),
      deps,
    );
    expect(((await first.json()) as { repliedCount: number }).repliedCount).toBe(1);

    const retry = await handleLinqWebhookPost(
      await makeSignedRequest(makeInboundV2026Payload({ eventId: "dup-99", text: "START" })),
      deps,
    );
    expect(((await retry.json()) as { duplicate: boolean }).duplicate).toBe(true);
    expect(outboundCount).toBe(1);

    // STOP unsubscribes and subsequent non-START message produces no reply
    const stopRes = await handleLinqWebhookPost(
      await makeSignedRequest(makeInboundV2026Payload({ eventId: "stop-1", text: "STOP" })),
      deps,
    );
    expect(((await stopRes.json()) as { repliedCount: number }).repliedCount).toBe(1);

    const afterStop = await handleLinqWebhookPost(
      await makeSignedRequest(makeInboundV2026Payload({ eventId: "stop-2", text: "hello?" })),
      deps,
    );
    expect(((await afterStop.json()) as { repliedCount: number }).repliedCount).toBe(0);
    expect(outboundCount).toBe(2);
  });
});
