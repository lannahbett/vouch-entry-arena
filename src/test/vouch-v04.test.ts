import { beforeEach, describe, expect, it } from "vitest";
import { computeStandardWebhookSignature } from "@/lib/linq";
import { processBrainMessage, resetEngineStateForTests } from "@/lib/vouch-engine";
import {
  createReferralRequest,
  getStalePendingReferrals,
  registerReferrer,
  verifyReferrerWorkEmail,
} from "@/lib/vouch-store";
import { handleFeedbackGet, handleFeedbackPost } from "@/routes/api/feedback";
import { handleMetricsGet } from "@/routes/api/metrics";
import { handleLinqWebhookPost } from "@/routes/api/webhooks/linq";

const TEST_WHSEC = "whsec_dm91Y2gtdGVzdC13ZWJob29rLXNlY3JldC0zMmJ5dGU=";
const TEST_API_KEY = "linq_test_api_key_v04";
const BASE_NOW_MS = 1_797_320_000_000;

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

describe("Vouch v0.4: Role Detection, Dual Identity, Feedback Capture, and 48h Follow-ups", () => {
  beforeEach(() => {
    resetEngineStateForTests();
  });

  it("recognizes a verified referrer phone on START and natural referrer phrases without forcing seeker onboarding", async () => {
    const reg = registerReferrer(
      {
        name: "Lannara",
        email: "lannara@eaton.com",
        company: "Eaton",
        schools: "ELTE",
        phone: "+36705411424",
      },
      BASE_NOW_MS,
    );
    if (!reg.ok) throw new Error("register failed");
    verifyReferrerWorkEmail(reg.referrer.id, reg.referrer.verifyCode, BASE_NOW_MS + 1000);

    const repliesSent: string[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("api.linqapp.com") && init?.body) {
        repliesSent.push(String(init.body));
      }
      return new Response("{}", { status: 200 });
    };

    // 1. Lannara texts START from her verified Eaton phone
    const startRes = await handleLinqWebhookPost(
      await signedLinqPost(
        {
          api_version: "v3",
          webhook_version: "2026-02-03",
          event_type: "message.received",
          event_id: "eat-1",
          data: {
            chat: { id: "chat-eaton", is_group: false },
            id: "eat-1",
            direction: "inbound",
            sender_handle: { handle: "+36705411424", is_me: false, service: "RCS" },
            parts: [{ type: "text", value: "START" }],
          },
        },
        BASE_NOW_MS + 2000,
        "wh-eat-1",
      ),
      {
        webhookSecret: TEST_WHSEC,
        apiKey: TEST_API_KEY,
        fetchImpl: mockFetch,
        nowMs: BASE_NOW_MS + 2000,
      },
    );
    expect(startRes.status).toBe(200);
    expect(repliesSent[0]).toContain(
      "Welcome back, Lannara! You are active as an insider for Eaton.",
    );
    expect(repliesSent[0]).toContain("Text SEEK if you're looking for a job yourself");

    // 2. Natural referrer sentence also confirms insider status
    const phraseRes = processBrainMessage({
      sessionId: "linq:eaton-test",
      seekerPhone: "+36705411424",
      channel: "linq",
      message: "I would like to refer people instead. I registered with my company email already.",
    });
    expect(phraseRes.activeRole).toBe("referrer");
    expect(phraseRes.replies[0]).toContain(
      "Welcome back, Lannara! You are active as an insider for Eaton.",
    );
  });

  it("supports switching between SEEK, REFER, and HIRE anytime without wiping saved seeker profile", () => {
    const sid = "dual-identity";

    // Start as seeker and save profile
    processBrainMessage({ sessionId: sid, message: "SEEK" });
    const onboarded = processBrainMessage({ sessionId: sid, message: "Sara, LUMS, Careem" });
    expect(onboarded.stage).toBe("awaiting_job");
    expect(onboarded.activeRole).toBe("seeker");

    // Switch to REFER (unverified user directed to /refer)
    const refRes = processBrainMessage({ sessionId: sid, message: "I want to vouch for people" });
    expect(refRes.activeRole).toBe("referrer");
    expect(refRes.replies[0]).toContain("/refer");

    // Switch to HIRE (recruiter $49 pilot)
    const hireRes = processBrainMessage({ sessionId: sid, message: "HIRE" });
    expect(hireRes.activeRole).toBe("recruiter");
    expect(hireRes.stage).toBe("pilot_intake");
    expect(hireRes.replies[0]).toContain("$49");

    // Switch back to SEEK — saved profile (Sara, LUMS, Careem) is preserved!
    const backToSeek = processBrainMessage({ sessionId: sid, message: "SEEK" });
    expect(backToSeek.activeRole).toBe("seeker");
    expect(backToSeek.stage).toBe("awaiting_job");
    expect(backToSeek.replies[0]).toContain("Sara");
    expect(backToSeek.replies[0]).toContain("LUMS");
    expect(backToSeek.replies[0]).toContain("still saved");
  });

  it("switches a verified referrer to seeker mode automatically when they paste a job URL", () => {
    const reg = registerReferrer(
      {
        name: "Anna",
        email: "anna@wise.com",
        company: "Wise",
        schools: "LUMS",
        phone: "+36301234567",
      },
      BASE_NOW_MS,
    );
    if (!reg.ok) throw new Error("register failed");
    verifyReferrerWorkEmail(reg.referrer.id, reg.referrer.verifyCode, BASE_NOW_MS + 1000);

    const sid = "dual-url";
    const r1 = processBrainMessage({
      sessionId: sid,
      seekerPhone: "+36301234567",
      channel: "linq",
      message: "START",
    });
    expect(r1.activeRole).toBe("referrer");

    const r2 = processBrainMessage({
      sessionId: sid,
      seekerPhone: "+36301234567",
      channel: "linq",
      message: "https://careers.acme.com/jobs/123",
    });
    expect(r2.activeRole).toBe("seeker");
    expect(r2.stage).toBe("onboarding");
    expect(r2.replies[0]).toContain("Got your job link");
  });

  it("captures product experience feedback via FEEDBACK text command and POST/GET /api/feedback with PII redaction", async () => {
    const sid = "fb-user";
    processBrainMessage({ sessionId: sid, message: "START" });
    processBrainMessage({ sessionId: sid, message: "Sara, LUMS, Careem" });

    // Inline feedback does not lose awaiting_job stage
    const inlineFb = processBrainMessage({
      sessionId: sid,
      message: "FEEDBACK: Love how fast it replies, contact me at sara@example.com!",
    });
    expect(inlineFb.stage).toBe("awaiting_job");
    expect(inlineFb.replies[0]).toContain("Thanks for your feedback");

    // Two-turn bare FEEDBACK
    const askFb = processBrainMessage({ sessionId: sid, message: "FEEDBACK" });
    expect(askFb.replies[0]).toContain("honest feedback");
    const saveFb = processBrainMessage({
      sessionId: sid,
      message: "Switching between referrer and seeker feels super clear now.",
    });
    expect(saveFb.stage).toBe("awaiting_job");
    expect(saveFb.replies[0]).toContain("Thanks for your feedback");

    // Web POST /api/feedback
    const webFbRes = await handleFeedbackPost(
      new Request("http://localhost/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Great UX on mobile +36705411424",
          role: "referrer",
          rating: 5,
          page: "/refer",
        }),
      }),
    );
    expect(webFbRes.status).toBe(201);

    // GET /api/feedback returns redacted feedback (zero raw email or phone!)
    const listRes = await handleFeedbackGet();
    expect(listRes.status).toBe(200);
    const listText = await listRes.text();
    expect(listText).not.toContain("sara@example.com");
    expect(listText).not.toContain("+36705411424");
    const parsed = JSON.parse(listText) as { count: number };
    expect(parsed.count).toBe(3);

    // Metrics counts feedback notes
    const metrics = (await (await handleMetricsGet()).json()) as {
      metrics: { feedbackNotes: number };
    };
    expect(metrics.metrics.feedbackNotes).toBe(3);
  });

  it("identifies pending referral requests older than 48 hours for follow-up", () => {
    const reg = registerReferrer(
      {
        name: "Peter",
        email: "peter@prezi.com",
        company: "Prezi",
        schools: "BME",
        phone: "+36309990000",
      },
      BASE_NOW_MS,
    );
    if (!reg.ok) throw new Error("register failed");
    verifyReferrerWorkEmail(reg.referrer.id, reg.referrer.verifyCode, BASE_NOW_MS + 1000);

    createReferralRequest({
      seekerSessionId: "s-stale",
      seekerName: "Zoltan",
      seekerSchool: "BME",
      seekerEmployer: "Wise",
      referrer: reg.referrer,
      jobTitle: "Product Manager",
      jobCompany: "Prezi",
      fitPercent: 82,
      strengths: ["Discovery", "Delivery"],
      gaps: ["Enterprise metrics"],
      matchedBy: "school",
      matchedValue: "BME",
      nowMs: BASE_NOW_MS,
    });

    expect(getStalePendingReferrals(BASE_NOW_MS + 47 * 60 * 60 * 1000).length).toBe(0);
    expect(getStalePendingReferrals(BASE_NOW_MS + 48 * 60 * 60 * 1000 + 1000).length).toBe(1);
  });
});
