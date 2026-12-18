import { beforeEach, describe, expect, it } from "vitest";
import { computeStandardWebhookSignature } from "@/lib/linq";
import { processBrainMessage, resetEngineStateForTests } from "@/lib/vouch-engine";
import { getPendingVerificationCodeForTests } from "@/lib/vouch-store";
import { handleCompaniesGet } from "@/routes/api/companies";
import { handleMetricsGet } from "@/routes/api/metrics";
import { handleReferralHandoffGet } from "@/routes/api/referrals/handoff";
import { handleReferralSummaryGet } from "@/routes/api/referrals/summary";
import { handleReferrersPost } from "@/routes/api/referrers";
import { handleReferrerVerifyPost } from "@/routes/api/referrers/verify";
import { handleLinqWebhookPost } from "@/routes/api/webhooks/linq";

const TEST_WHSEC = "whsec_dm91Y2gtdGVzdC13ZWJob29rLXNlY3JldC0zMmJ5dGU=";
const TEST_API_KEY = "linq_test_api_key_v03";
const BASE_NOW_MS = 1_797_300_000_000;

async function signedLinqPost(
  payload: Record<string, unknown>,
  nowMs: number,
  webhookId: string,
): Promise<Request> {
  const rawBody = JSON.stringify(payload);
  const ts = String(Math.floor(nowMs / 1000));
  const sig = await computeStandardWebhookSignature(TEST_WHSEC, webhookId, ts, rawBody);
  return new Request("https://vouch-entry-arena.lovable.app/api/webhooks/linq", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "webhook-id": webhookId,
      "webhook-timestamp": ts,
      "webhook-signature": sig,
    },
    body: rawBody,
  });
}

function makeLinqEvent(params: { eventId: string; chatId: string; sender: string; text: string }) {
  return {
    api_version: "v3",
    webhook_version: "2026-02-03",
    event_type: "message.received",
    event_id: params.eventId,
    created_at: "2026-12-15T09:00:00Z",
    data: {
      chat: { id: params.chatId, is_group: false },
      id: params.eventId,
      direction: "inbound",
      sender_handle: { handle: params.sender, is_me: false, service: "iMessage" },
      parts: [{ type: "text", value: params.text }],
    },
  };
}

describe("Vouch v0.3 Both Sides: referrer verification, real two-sided routing, and pitch metrics", () => {
  beforeEach(() => {
    resetEngineStateForTests();
  });

  it("rejects personal emails and verifies corporate work emails, exposing company in GET /api/companies", async () => {
    // Reject personal email
    const badReq = new Request("http://localhost/api/referrers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Anna",
        email: "anna@gmail.com",
        company: "Stripe",
        schools: "ELTE",
        phone: "+36301234567",
      }),
    });
    expect((await handleReferrersPost(badReq)).status).toBe(400);

    // Register with corporate work email
    const regReq = new Request("http://localhost/api/referrers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Anna",
        email: "anna@wise.com",
        company: "Wise",
        role: "Engineering",
        schools: "ELTE, LUMS",
        pastEmployers: "Prezi",
        monthlyLimit: 2,
        phone: "+36301234567",
      }),
    });
    const regRes = await handleReferrersPost(regReq, { nowMs: BASE_NOW_MS });
    expect(regRes.status).toBe(201);
    const regBody = (await regRes.json()) as {
      ok: boolean;
      referrerId: string;
      companyDomain: string;
      verificationCode?: string;
    };
    expect(regBody.companyDomain).toBe("wise.com");
    // Security guarantee: verificationCode is NEVER leaked in HTTP responses!
    expect(regBody.verificationCode).toBeUndefined();
    const pendingCode = getPendingVerificationCodeForTests(regBody.referrerId);
    expect(pendingCode).toMatch(/^\d{6}$/);

    // Before verification, companies stays sample
    const beforeCo = (await (await handleCompaniesGet()).json()) as { source: string };
    expect(beforeCo.source).toBe("sample");

    // Wrong code rejected
    const wrongVerify = await handleReferrerVerifyPost(
      new Request("http://localhost/api/referrers/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referrerId: regBody.referrerId, code: "000000" }),
      }),
      BASE_NOW_MS + 1000,
    );
    expect(wrongVerify.status).toBe(400);

    // Correct code verifies and publishes Wise to /api/companies
    const okVerify = await handleReferrerVerifyPost(
      new Request("http://localhost/api/referrers/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          referrerId: regBody.referrerId,
          code: pendingCode,
        }),
      }),
      BASE_NOW_MS + 2000,
    );
    expect(okVerify.status).toBe(200);

    const afterCo = (await (await handleCompaniesGet()).json()) as {
      source: string;
      companies: { name: string; verifiedReferrers: number; sharedSchools: string[] }[];
    };
    expect(afterCo.source).toBe("live");
    expect(afterCo.companies[0]).toMatchObject({
      name: "Wise",
      verifiedReferrers: 1,
    });
  });

  it("verifies a referrer statelessly across a cold Worker isolate reset and sends email via Brevo when configured", async () => {
    let brevoCalled = false;
    const mockFetch: typeof fetch = async (input) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url === "https://api.brevo.com/v3/smtp/email") {
        brevoCalled = true;
        return new Response(JSON.stringify({ messageId: "msg-1" }), { status: 201 });
      }
      return new Response("{}", { status: 200 });
    };

    const regRes = await handleReferrersPost(
      new Request("http://localhost/api/referrers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Lannara",
          email: "lannara@eaton.com",
          company: "Eaton",
          schools: "ELTE",
          phone: "+36301112222",
        }),
      }),
      {
        brevoApiKey: "xkeysib-test",
        fromEmail: "vouch@example.com",
        signingSecret: TEST_WHSEC,
        fetchImpl: mockFetch,
        nowMs: BASE_NOW_MS,
      },
    );
    expect(regRes.status).toBe(201);
    const regBody = (await regRes.json()) as {
      referrerId: string;
      verificationToken: string;
      emailSent: boolean;
      verificationCode?: string;
    };
    expect(brevoCalled).toBe(true);
    expect(regBody.emailSent).toBe(true);
    // When email was actually sent, code is NOT leaked in the HTTP response
    expect(regBody.verificationCode).toBeUndefined();
    expect(regBody.verificationToken).toBeTruthy();

    // Now test instant-code registration + full in-memory wipe (simulating a different Cloudflare Worker isolate!)
    const reg2Res = await handleReferrersPost(
      new Request("http://localhost/api/referrers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Lannara",
          email: "lannara2@eaton.com",
          company: "Eaton",
          schools: "ELTE",
          phone: "+36301112223",
        }),
      }),
      { signingSecret: TEST_WHSEC, nowMs: BASE_NOW_MS },
    );
    const reg2 = (await reg2Res.json()) as {
      referrerId: string;
      verificationToken: string;
      verificationCode?: string;
    };
    expect(reg2.verificationCode).toBeUndefined();
    const reg2Code = getPendingVerificationCodeForTests(reg2.referrerId);
    expect(reg2Code).toMatch(/^\d{6}$/);
    // Decoded verificationToken must NOT contain plaintext OTP!
    const tokPayloadB64 = reg2.verificationToken.split(".")[0] ?? "";
    const tokDecoded = atob(tokPayloadB64.replace(/-/g, "+").replace(/_/g, "/"));
    expect(tokDecoded).not.toContain(reg2Code ?? "");
    expect(tokDecoded).toContain("vc_");

    // Wipe all in-memory Maps to simulate Cloudflare routing /verify to a brand-new cold Worker isolate
    resetEngineStateForTests();

    const verifyRes = await handleReferrerVerifyPost(
      new Request("http://localhost/api/referrers/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          referrerId: reg2.referrerId,
          code: reg2Code,
          verificationToken: reg2.verificationToken,
        }),
      }),
      BASE_NOW_MS + 5000,
      TEST_WHSEC,
    );
    expect(verifyRes.status).toBe(200);
    const verBody = (await verifyRes.json()) as { verified: boolean; company: string };
    expect(verBody.verified).toBe(true);
    expect(verBody.company).toBe("Eaton");
  });

  it("routes a real seeker ASK to a verified referrer over Linq, unlocks handoff ONLY on YES, and records pitch metrics", async () => {
    // 1. Register & verify referrer Anna at Wise (+36301234567)
    const regRes = await handleReferrersPost(
      new Request("http://localhost/api/referrers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Anna",
          email: "anna@wise.com",
          company: "Wise",
          schools: "LUMS",
          pastEmployers: "Prezi",
          monthlyLimit: 2,
          phone: "+36301234567",
        }),
      }),
      { nowMs: BASE_NOW_MS },
    );
    const reg = (await regRes.json()) as { referrerId: string };
    const code = getPendingVerificationCodeForTests(reg.referrerId);
    await handleReferrerVerifyPost(
      new Request("http://localhost/api/referrers/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referrerId: reg.referrerId, code }),
      }),
      BASE_NOW_MS + 1000,
    );

    const sentMessages: { url: string; body: Record<string, unknown> }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("api.linqapp.com") && init?.body) {
        sentMessages.push({
          url,
          body: JSON.parse(String(init.body)) as Record<string, unknown>,
        });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const deps = {
      webhookSecret: TEST_WHSEC,
      apiKey: TEST_API_KEY,
      fetchImpl: mockFetch,
    };

    // 2. Seeker Sara (+923001112222) onboards & sends Wise job link & replies ASK
    await handleLinqWebhookPost(
      await signedLinqPost(
        makeLinqEvent({
          eventId: "s1",
          chatId: "chat-sara",
          sender: "+923001112222",
          text: "START",
        }),
        BASE_NOW_MS,
        "wh-s1",
      ),
      { ...deps, nowMs: BASE_NOW_MS },
    );
    await handleLinqWebhookPost(
      await signedLinqPost(
        makeLinqEvent({
          eventId: "s2",
          chatId: "chat-sara",
          sender: "+923001112222",
          text: "Sara, LUMS, Careem",
        }),
        BASE_NOW_MS + 5_000,
        "wh-s2",
      ),
      { ...deps, nowMs: BASE_NOW_MS + 5_000 },
    );
    await handleLinqWebhookPost(
      await signedLinqPost(
        makeLinqEvent({
          eventId: "s3",
          chatId: "chat-sara",
          sender: "+923001112222",
          text: "https://careers.wise.com/jobs/software-engineer",
        }),
        BASE_NOW_MS + 10_000,
        "wh-s3",
      ),
      { ...deps, nowMs: BASE_NOW_MS + 10_000 },
    );
    const askRes = await handleLinqWebhookPost(
      await signedLinqPost(
        makeLinqEvent({ eventId: "s4", chatId: "chat-sara", sender: "+923001112222", text: "ASK" }),
        BASE_NOW_MS + 15_000,
        "wh-s4",
      ),
      { ...deps, nowMs: BASE_NOW_MS + 15_000 },
    );
    const askBody = (await askRes.json()) as { referrerNotified: boolean };
    expect(askBody.referrerNotified).toBe(true);

    // Check anonymous referrer dispatch message (NO seeker name or phone before YES!)
    const referrerDispatch = sentMessages.find((m) =>
      JSON.stringify(m.body["to"] ?? "").includes("+36301234567"),
    );
    expect(referrerDispatch).toBeDefined();
    const dispatchText = JSON.stringify(referrerDispatch?.body);
    expect(dispatchText).toContain("LUMS graduate");
    expect(dispatchText).not.toContain("Sara");
    expect(dispatchText).not.toContain("+923001112222");

    // 3. Referrer Anna replies YES from her own phone 30 seconds later
    const yesRes = await handleLinqWebhookPost(
      await signedLinqPost(
        makeLinqEvent({
          eventId: "r1",
          chatId: "chat-anna",
          sender: "+36301234567",
          text: "YES",
        }),
        BASE_NOW_MS + 45_000,
        "wh-r1",
      ),
      { ...deps, nowMs: BASE_NOW_MS + 45_000 },
    );
    const yesBody = (await yesRes.json()) as {
      mode: string;
      decision: string;
      seekerNotified: boolean;
    };
    expect(yesBody.mode).toBe("referrer_decision");
    expect(yesBody.decision).toBe("YES");
    expect(yesBody.seekerNotified).toBe(true);

    // Extract handoff token from referrer confirmation and verify GET /api/referrals/handoff unlocks Sara's details
    const annaReply = sentMessages.find((m) => m.url.includes("chat-anna"));
    const annaText = JSON.stringify(annaReply?.body ?? {});
    const tokenMatch = annaText.match(/handoff\?token=([a-f0-9]+)/);
    expect(tokenMatch?.[1]).toBeDefined();

    const handoffRes = await handleReferralHandoffGet(
      new Request(
        `https://vouch-entry-arena.lovable.app/api/referrals/handoff?token=${tokenMatch?.[1]}`,
      ),
    );
    expect(handoffRes.status).toBe(200);
    const handoffBody = (await handoffRes.json()) as {
      consentApproved: boolean;
      candidate: { seekerName: string; jobCompany: string };
    };
    expect(handoffBody.consentApproved).toBe(true);
    expect(handoffBody.candidate.seekerName).toBe("Sara");
    expect(handoffBody.candidate.jobCompany).toBe("Wise");

    // Seeker chat received the YES notification
    const saraNotif = sentMessages.filter((m) => m.url.includes("chat-sara")).at(-1);
    expect(JSON.stringify(saraNotif?.body)).toContain("agreed to refer you");

    // 4. Pitch metrics reflect onboarded seeker, request, 100% YES rate, and 0 PII
    const metricsBody = (await (await handleMetricsGet()).json()) as {
      privacySafe: boolean;
      metrics: {
        seekersOnboarded: number;
        verifiedReferrers: number;
        requestsSent: number;
        yesRatePercent: number | null;
        responses: { yes: number };
      };
    };
    expect(metricsBody.privacySafe).toBe(true);
    expect(metricsBody.metrics.seekersOnboarded).toBe(1);
    expect(metricsBody.metrics.verifiedReferrers).toBe(1);
    expect(metricsBody.metrics.requestsSent).toBe(1);
    expect(metricsBody.metrics.responses.yes).toBe(1);
    expect(metricsBody.metrics.yesRatePercent).toBe(100);
    expect(JSON.stringify(metricsBody)).not.toContain("Sara");
    expect(JSON.stringify(metricsBody)).not.toContain("+923001112222");
  });

  it("enforces contact-free summary on FLAG, blocks handoff without YES, and handles PILOT employer intake", async () => {
    // Register & verify referrer for FLAG test
    const regRes = await handleReferrersPost(
      new Request("http://localhost/api/referrers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Peter",
          email: "peter@prezi.com",
          company: "Prezi",
          schools: "BME",
          monthlyLimit: 1,
          phone: "+36309998888",
        }),
      }),
      { nowMs: BASE_NOW_MS },
    );
    const reg = (await regRes.json()) as { referrerId: string };
    const code = getPendingVerificationCodeForTests(reg.referrerId);
    await handleReferrerVerifyPost(
      new Request("http://localhost/api/referrers/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referrerId: reg.referrerId, code }),
      }),
      BASE_NOW_MS + 1000,
    );

    const sentMessages: { url: string; body: Record<string, unknown> }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("api.linqapp.com") && init?.body) {
        sentMessages.push({ url, body: JSON.parse(String(init.body)) as Record<string, unknown> });
      }
      return new Response("{}", { status: 200 });
    };
    const deps = { webhookSecret: TEST_WHSEC, apiKey: TEST_API_KEY, fetchImpl: mockFetch };

    // Seeker sends ASK to Prezi
    await handleLinqWebhookPost(
      await signedLinqPost(
        makeLinqEvent({ eventId: "f1", chatId: "c-f", sender: "+36201112222", text: "START" }),
        BASE_NOW_MS,
        "wf1",
      ),
      { ...deps, nowMs: BASE_NOW_MS },
    );
    await handleLinqWebhookPost(
      await signedLinqPost(
        makeLinqEvent({
          eventId: "f2",
          chatId: "c-f",
          sender: "+36201112222",
          text: "Zoltan, BME, Wise",
        }),
        BASE_NOW_MS + 1000,
        "wf2",
      ),
      { ...deps, nowMs: BASE_NOW_MS + 1000 },
    );
    await handleLinqWebhookPost(
      await signedLinqPost(
        makeLinqEvent({
          eventId: "f3",
          chatId: "c-f",
          sender: "+36201112222",
          text: "https://careers.prezi.com/jobs/product-manager",
        }),
        BASE_NOW_MS + 2000,
        "wf3",
      ),
      { ...deps, nowMs: BASE_NOW_MS + 2000 },
    );
    await handleLinqWebhookPost(
      await signedLinqPost(
        makeLinqEvent({ eventId: "f4", chatId: "c-f", sender: "+36201112222", text: "ASK" }),
        BASE_NOW_MS + 3000,
        "wf4",
      ),
      { ...deps, nowMs: BASE_NOW_MS + 3000 },
    );

    // Referrer replies FLAG
    await handleLinqWebhookPost(
      await signedLinqPost(
        makeLinqEvent({ eventId: "f5", chatId: "c-p", sender: "+36309998888", text: "FLAG" }),
        BASE_NOW_MS + 13000,
        "wf5",
      ),
      { ...deps, nowMs: BASE_NOW_MS + 13000 },
    );

    const peterReply = sentMessages.find((m) => m.url.includes("c-p"));
    const sumToken = JSON.stringify(peterReply?.body ?? {}).match(
      /summary\?token=([a-f0-9]+)/,
    )?.[1];
    expect(sumToken).toBeDefined();

    // Summary endpoint returns NO contact info or name
    const sumRes = await handleReferralSummaryGet(
      new Request(`https://vouch-entry-arena.lovable.app/api/referrals/summary?token=${sumToken}`),
    );
    expect(sumRes.status).toBe(200);
    const sumText = await sumRes.text();
    expect(sumText).toContain("contactPrivate");
    expect(sumText).not.toContain("Zoltan");
    expect(sumText).not.toContain("+36201112222");

    // Handoff endpoint refuses summary token / non-YES request
    const badHandoff = await handleReferralHandoffGet(
      new Request(`https://vouch-entry-arena.lovable.app/api/referrals/handoff?token=${sumToken}`),
    );
    expect(badHandoff.status).toBe(404);

    // Employer PILOT flow records pilotLead in metrics
    const p1 = processBrainMessage({ sessionId: "emp-1", message: "PILOT" });
    expect(p1.stage).toBe("pilot_intake");
    const p2 = processBrainMessage({ sessionId: "emp-1", message: "Acme Labs, hr@acmelabs.io" });
    expect(p2.stage).toBe("idle");

    const metricsBody = (await (await handleMetricsGet()).json()) as {
      metrics: { pilotLeads: number; responses: { flag: number } };
    };
    expect(metricsBody.metrics.pilotLeads).toBe(1);
    expect(metricsBody.metrics.responses.flag).toBe(1);
  });
});
