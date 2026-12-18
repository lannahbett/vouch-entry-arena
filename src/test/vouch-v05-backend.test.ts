import { beforeEach, describe, expect, it } from "vitest";
import { formatFitReportForText, generateSmartFitReport } from "@/lib/fit-engine";
import { computeStandardWebhookSignature, parseLinqWebhookPayload } from "@/lib/linq";
import {
  enrichBrainResponseWithAI,
  handleRealReferrerDecision,
  processBrainMessage,
  resetEngineStateForTests,
} from "@/lib/vouch-engine";
import {
  approvePendingReferrer,
  createReferralRequest,
  getProEntitlement,
  registerReferrer,
  verifyReferrerWorkEmail,
} from "@/lib/vouch-store";
import { handleBadgesGet } from "@/routes/api/badges";
import { handleBrainPost } from "@/routes/api/brain";
import { handleMetricsGet } from "@/routes/api/metrics";
import { handleProfileDelete, handleProfileGet, handleProfilePost } from "@/routes/api/profile";
import { handleTurnsGet } from "@/routes/api/turns";
import { handleVisitPost } from "@/routes/api/visit";
import { handleLinqWebhookPost } from "@/routes/api/webhooks/linq";
import {
  computeStripeWebhookSignature,
  handleStripeWebhookPost,
} from "@/routes/api/webhooks/stripe";

const BASE_NOW_MS = 1_797_350_000_000;
const TEST_STRIPE_SECRET = "whsec_test_stripe_vouch_v05_secret";

describe("Vouch v0.5 Smarter Fit backend: AI fit reports, /api/profile, PRO + Stripe webhook, and Connector badges", () => {
  beforeEach(() => {
    resetEngineStateForTests();
  });

  it("stays honest without skills, then computes a real fit score with 3 strengths, 2 gaps, and 1 CV rewrite after SKILLS", () => {
    const sid = "v05-honest";
    processBrainMessage({ sessionId: sid, message: "START" });
    processBrainMessage({ sessionId: sid, message: "Sara, LUMS, Careem" });
    const jobRes = processBrainMessage({
      sessionId: sid,
      message: "https://careers.acme.com/jobs/123",
    });
    expect(jobRes.stage).toBe("awaiting_ask");
    expect(jobRes.replies[0]).toContain("attach your CV (PDF)");

    // TIPS before sharing skills stays transparent and preserves awaiting_ask stage
    const tipsBefore = processBrainMessage({ sessionId: sid, message: "TIPS" });
    expect(tipsBefore.stage).toBe("awaiting_ask");
    expect(tipsBefore.fitReport?.score).toBeNull();
    expect(tipsBefore.fitReport?.strengths).toHaveLength(3);
    expect(tipsBefore.fitReport?.improvements).toHaveLength(2);
    expect(tipsBefore.replies[0]).toContain("3 strengths:");
    expect(tipsBefore.replies[0]).toContain("2 improvement areas:");
    expect(tipsBefore.replies[0]).toContain("1 CV suggestion:");

    // Now seeker texts SKILLS -> recalculates real fit score grounded in Figma & UX research
    const skillsRes = processBrainMessage({
      sessionId: sid,
      message: "SKILLS: Figma, UX research, prototyping, design system, 4 yrs product design",
    });
    expect(skillsRes.stage).toBe("awaiting_ask");
    expect(skillsRes.fitReport?.source).toBe("skills_analysis");
    expect(skillsRes.fitReport?.score).not.toBeNull();
    expect((skillsRes.fitReport?.score ?? 0) >= 70).toBe(true);
    expect(skillsRes.replies[0]).toContain("Saved your skills");
    expect(skillsRes.replies[1]).toContain("3 strengths:");
  });

  it("enriches fit reports with Gemini 2.5 Flash JSON when GEMINI_API_KEY is supplied", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      score: 88,
                      strengths: [
                        {
                          title: "Strong React & TypeScript",
                          detail: "Matches core frontend stack.",
                        },
                        { title: "Production delivery at Careem", detail: "Proven scale." },
                        { title: "Testing discipline", detail: "Writes automated checks." },
                      ],
                      improvements: [
                        { title: "Web performance metrics", detail: "Quantify LCP/INP wins." },
                        { title: "Design system ownership", detail: "Highlight component reuse." },
                      ],
                      cvSuggestion: {
                        before: "Built frontend screens in React.",
                        after: "Shipped React & TypeScript checkout flow cutting load time by 32%.",
                        action: "Put your strongest shipped metric in bullet #1.",
                      },
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );

    const directAi = await generateSmartFitReport(
      {
        seekerName: "Ali",
        school: "FAST NUCES",
        employer: "Careem",
        skills: ["React", "TypeScript", "Testing"],
        cvSummary: "Built React and TypeScript web apps at Careem for 3 years.",
        jobTitle: "Frontend Engineer",
        jobCompany: "Stripe",
        proUnlocked: true,
      },
      { apiKey: "test-gemini-key", fetchImpl: mockFetch },
    );
    expect(directAi.source).toBe("ai");
    expect(directAi.score).toBe(88);
    expect(directAi.cvSuggestion.after).toContain("32%");

    // Also verify enrichBrainResponseWithAI upgrades a TIPS response cleanly
    const sid = "v05-ai-brain";
    processBrainMessage({ sessionId: sid, message: "START" });
    processBrainMessage({ sessionId: sid, message: "Ali, FAST NUCES, Careem" });
    processBrainMessage({ sessionId: sid, message: "SKILLS: React, TypeScript, Testing" });
    processBrainMessage({ sessionId: sid, message: "Frontend Engineer at Stripe" });
    const baseTips = processBrainMessage({ sessionId: sid, message: "TIPS" });
    const enriched = await enrichBrainResponseWithAI(
      { sessionId: sid, message: "TIPS" },
      baseTips,
      { apiKey: "test-gemini-key", fetchImpl: mockFetch },
    );
    expect(enriched.fitReport?.source).toBe("ai");
    expect(enriched.replies[0]).toContain("88%");
  });

  it("persists optional seeker profiles via /api/profile, uses extra schools for matching, and wipes on DELETE", async () => {
    const ref = registerReferrer(
      {
        verificationMethod: "linkedin",
        name: "Elena",
        linkedinUrl: "https://www.linkedin.com/in/elena-stripe-demo",
        company: "Stripe",
        schools: "TU Berlin",
        phone: "+4915100001111",
      },
      BASE_NOW_MS,
    );
    if (!ref.ok) throw new Error("referrer setup failed");
    approvePendingReferrer(ref.referrer.id, BASE_NOW_MS + 100);

    // Save extra school (TU Berlin) + skills via POST /api/profile
    const saveRes = await handleProfilePost(
      new Request("http://localhost/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: "+923009998877",
          schools: "TU Berlin",
          employers: "Systems Limited",
          skills: "React, TypeScript, Node.js",
          cvSummary: "3 years building payment UIs in React and TypeScript.",
        }),
      }),
    );
    expect(saveRes.status).toBe(200);
    const saveBody = (await saveRes.json()) as { profileToken: string };
    expect(saveBody.profileToken).toBeTruthy();

    const getRes = await handleProfileGet(
      new Request(
        `http://localhost/api/profile?phone=%2B923009998877&token=${encodeURIComponent(saveBody.profileToken)}`,
      ),
    );
    const getBody = (await getRes.json()) as { found: boolean; profile: { skills: string[] } };
    expect(getBody.found).toBe(true);
    expect(getBody.profile.skills).toContain("React");

    // Seeker onboards with primary school FAST NUCES, yet matches Elena at Stripe via extra school TU Berlin!
    const sid = "linq:profile-match";
    processBrainMessage({
      sessionId: sid,
      seekerPhone: "+923009998877",
      channel: "linq",
      message: "START",
    });
    processBrainMessage({
      sessionId: sid,
      seekerPhone: "+923009998877",
      channel: "linq",
      message: "Bilal, FAST NUCES, Careem",
    });
    const matchRes = processBrainMessage({
      sessionId: sid,
      seekerPhone: "+923009998877",
      channel: "linq",
      message: "Frontend Engineer at Stripe",
    });
    expect(matchRes.stage).toBe("awaiting_ask");
    expect(matchRes.replies[1]).toContain("TU Berlin");

    // DELETE via API requires valid profileToken and wipes profile cleanly
    const delRes = await handleProfileDelete(
      new Request(
        `http://localhost/api/profile?phone=%2B923009998877&token=${encodeURIComponent(saveBody.profileToken)}`,
        { method: "DELETE" },
      ),
    );
    expect(delRes.status).toBe(200);
    const afterDel = (await (
      await handleProfileGet(new Request("http://localhost/api/profile?phone=%2B923009998877"))
    ).json()) as { found: boolean };
    expect(afterDel.found).toBe(false);
  });

  it("verifies Stripe webhooks, unlocks 5 Pro Fit Pack credits idempotently, consumes credits on TIPS, and records Founding Partners", async () => {
    // Reject bad signature
    const badRes = await handleStripeWebhookPost(
      new Request("http://localhost/api/webhooks/stripe", {
        method: "POST",
        headers: { "stripe-signature": "t=123,v1=deadbeef" },
        body: "{}",
      }),
      { webhookSecret: TEST_STRIPE_SECRET, nowMs: BASE_NOW_MS },
    );
    expect(badRes.status).toBe(401);

    // Valid $5 Pro Fit Pack checkout.session.completed event
    const proPayload = JSON.stringify({
      id: "evt_pro_1",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_pro_001",
          amount_total: 500,
          client_reference_id: "+923001239999",
          metadata: { product: "pro_fit_pack" },
        },
      },
    });
    const ts = String(Math.floor(BASE_NOW_MS / 1000));
    const sig = await computeStripeWebhookSignature(TEST_STRIPE_SECRET, ts, proPayload);

    const linqSent: string[] = [];
    const mockLinqFetch: typeof fetch = async (_input, init) => {
      if (init?.body) linqSent.push(String(init.body));
      return new Response("{}", { status: 200 });
    };

    const okRes = await handleStripeWebhookPost(
      new Request("http://localhost/api/webhooks/stripe", {
        method: "POST",
        headers: { "Content-Type": "application/json", "stripe-signature": sig },
        body: proPayload,
      }),
      {
        webhookSecret: TEST_STRIPE_SECRET,
        linqApiKey: "linq_test_key",
        fetchImpl: mockLinqFetch,
        nowMs: BASE_NOW_MS,
      },
    );
    expect(okRes.status).toBe(200);
    const okBody = (await okRes.json()) as {
      granted: boolean;
      creditsRemaining: number;
      notified: boolean;
    };
    expect(okBody.granted).toBe(true);
    expect(okBody.creditsRemaining).toBe(5);
    expect(okBody.notified).toBe(true);
    expect(linqSent[0]).toContain("5 full AI fit reports");

    // Duplicate webhook with same session ID is idempotent (still 5 credits, not 10!)
    const dupRes = await handleStripeWebhookPost(
      new Request("http://localhost/api/webhooks/stripe", {
        method: "POST",
        headers: { "Content-Type": "application/json", "stripe-signature": sig },
        body: proPayload,
      }),
      { webhookSecret: TEST_STRIPE_SECRET, nowMs: BASE_NOW_MS + 1000 },
    );
    const dupBody = (await dupRes.json()) as { granted: boolean; creditsRemaining: number };
    expect(dupBody.granted).toBe(false);
    expect(dupBody.creditsRemaining).toBe(5);

    // PRO command reports 5 credits left, and TIPS consumes 1 credit -> 4 left!
    const sid = "linq:pro-user";
    const proCheck = processBrainMessage({
      sessionId: sid,
      seekerPhone: "+923001239999",
      channel: "linq",
      message: "PRO",
    });
    expect(proCheck.replies[0]).toContain("5 of 5");

    processBrainMessage({
      sessionId: sid,
      seekerPhone: "+923001239999",
      channel: "linq",
      message: "START",
    });
    processBrainMessage({
      sessionId: sid,
      seekerPhone: "+923001239999",
      channel: "linq",
      message: "Sara, LUMS, Careem",
    });
    processBrainMessage({
      sessionId: sid,
      seekerPhone: "+923001239999",
      channel: "linq",
      message: "SKILLS: Figma, UX research",
    });
    processBrainMessage({
      sessionId: sid,
      seekerPhone: "+923001239999",
      channel: "linq",
      message: "https://careers.acme.com/jobs/123",
    });
    const proTips = processBrainMessage({
      sessionId: sid,
      seekerPhone: "+923001239999",
      channel: "linq",
      message: "TIPS",
    });
    expect(proTips.fitReport?.proUnlocked).toBe(true);
    expect(proTips.proCredits).toBe(4);
    expect(getProEntitlement("+923001239999").creditsRemaining).toBe(4);

    // $49 Founding Partner Pilot checkout records paid partner in metrics
    const partnerPayload = JSON.stringify({
      id: "evt_partner_1",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_partner_001",
          amount_total: 4900,
          metadata: { product: "founding_partner", company: "Nordic Cloud" },
        },
      },
    });
    const sigPartner = await computeStripeWebhookSignature(TEST_STRIPE_SECRET, ts, partnerPayload);
    const partnerRes = await handleStripeWebhookPost(
      new Request("http://localhost/api/webhooks/stripe", {
        method: "POST",
        headers: { "Content-Type": "application/json", "stripe-signature": sigPartner },
        body: partnerPayload,
      }),
      { webhookSecret: TEST_STRIPE_SECRET, nowMs: BASE_NOW_MS },
    );
    expect(partnerRes.status).toBe(200);

    const metrics = (await (await handleMetricsGet()).json()) as {
      metrics: { proUsers: number; paidFoundingPartners: number };
    };
    expect(metrics.metrics.proUsers).toBe(1);
    expect(metrics.metrics.paidFoundingPartners).toBe(1);
  });

  it("awards privacy-safe Connector Badges (Founding Connector, First Vouch, Fast Responder) on GET /api/badges", async () => {
    const reg = registerReferrer(
      {
        name: "Secret Insider Name",
        email: "insider@nordiccloud.io",
        company: "Nordic Cloud",
        schools: "BME",
        phone: "+36305559999",
      },
      BASE_NOW_MS,
    );
    if (!reg.ok) throw new Error("setup failed");
    verifyReferrerWorkEmail(reg.referrer.id, reg.referrer.verifyCode, BASE_NOW_MS + 500);

    createReferralRequest({
      seekerSessionId: "s-badge",
      seekerName: "Zoltan",
      seekerSchool: "BME",
      seekerEmployer: "Careem",
      referrer: reg.referrer,
      jobTitle: "Backend Engineer",
      jobCompany: "Nordic Cloud",
      fitPercent: 85,
      strengths: ["Node.js", "SQL"],
      gaps: ["Scale"],
      matchedBy: "school",
      matchedValue: "BME",
      nowMs: BASE_NOW_MS + 1000,
    });
    handleRealReferrerDecision({
      referrerPhone: "+36305559999",
      decision: "YES",
      nowMs: BASE_NOW_MS + 61_000,
    });

    const res = await handleBadgesGet();
    expect(res.status).toBe(200);
    const text = await res.text();
    // Zero PII exposed on public badges leaderboard!
    expect(text).not.toContain("Secret Insider Name");
    expect(text).not.toContain("insider@nordiccloud.io");
    expect(text).not.toContain("+36305559999");

    const parsed = JSON.parse(text) as {
      source: string;
      leaderboard: { company: string; approvals: number; badges: { id: string }[] }[];
    };
    expect(parsed.source).toBe("live");
    expect(parsed.leaderboard[0]?.company).toBe("Nordic Cloud");
    expect(parsed.leaderboard[0]?.approvals).toBe(1);
    const badgeIds = parsed.leaderboard[0]?.badges.map((b) => b.id) ?? [];
    expect(badgeIds).toContain("founding_connector");
    expect(badgeIds).toContain("first_vouch");
    expect(badgeIds).toContain("fast_responder");
  });

  it("persists seeker conversation sessions and live redacted /api/turns across cold Cloudflare Worker isolate wipes", async () => {
    // Simulate Upstash Redis key-value store surviving across cold isolate restarts
    const fakeUpstash = new Map<string, string>();
    const storageDeps = {
      readJson: async <T>(key: string): Promise<T | null> => {
        const raw = fakeUpstash.get(key);
        return raw ? (JSON.parse(raw) as T) : null;
      },
      writeJson: async <T>(key: string, value: T): Promise<boolean> => {
        fakeUpstash.set(key, JSON.stringify(value));
        return true;
      },
    };

    const sid = "cf-worker-isolate-test";
    const send = async (message: string) => {
      // Wipe ALL in-memory Maps before every single request to simulate a brand-new Worker isolate!
      resetEngineStateForTests();
      const res = await handleBrainPost(
        new Request("http://localhost/api/brain", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: sid, phone: "+923005551234", message }),
        }),
        storageDeps,
      );
      expect(res.status).toBe(200);
      return (await res.json()) as {
        stage: string;
        replies: string[];
        fitReport?: { score: number | null; strengths: unknown[] };
      };
    };

    // Turn 1: START
    const t1 = await send("START");
    expect(t1.stage).toBe("onboarding");

    // Turn 2 (new isolate!): Ali, LUMS, Careem
    const t2 = await send("Ali, LUMS, Careem");
    expect(t2.stage).toBe("awaiting_job");
    expect(t2.replies[0]).toContain("Thanks, Ali!");

    // Turn 3 (new isolate!): Job link — must NOT forget Ali!
    const t3 = await send("https://careers.acme.com/jobs/123");
    expect(t3.stage).toBe("awaiting_ask");
    expect(t3.replies.join(" ")).toContain("Product Designer at Acme");
    expect(t3.replies.join(" ")).toContain("LUMS");

    // Turn 4 (new isolate!): SKILLS
    const t4 = await send("SKILLS: Figma, UX research, prototyping");
    expect(t4.stage).toBe("awaiting_ask");
    expect(t4.replies[0]).toContain("Saved your skills");

    // Turn 5 (new isolate!): TIPS returns full 3/2/1 Smarter Fit report (never default greeting!)
    const t5 = await send("TIPS");
    expect(t5.stage).toBe("awaiting_ask");
    expect(t5.replies[0]).toContain("3 strengths:");
    expect(t5.replies[0]).toContain("1 CV suggestion:");
    expect(t5.fitReport?.strengths).toHaveLength(3);

    // Cold isolate GET /api/turns returns LIVE redacted turns (never sample!) with zero PII
    resetEngineStateForTests();
    const turnsRes = await handleTurnsGet({ readJson: storageDeps.readJson });
    expect(turnsRes.status).toBe(200);
    const turnsBody = (await turnsRes.json()) as {
      source: string;
      redacted: boolean;
      turns: { text: string }[];
    };
    expect(turnsBody.source).toBe("live");
    expect(turnsBody.redacted).toBe(true);
    expect(turnsBody.turns.length).toBeGreaterThan(0);
    expect(JSON.stringify(turnsBody.turns)).not.toContain("+923005551234");
  });

  it("tracks unique visitors and countries via POST /api/visit (filtering bots & deduplicating reloads) and exposes them in GET /api/metrics", async () => {
    // 1. Bots and crawlers are ignored cleanly
    const botRes = await handleVisitPost(
      new Request("http://localhost/api/visit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
          "cf-ipcountry": "US",
        },
        body: JSON.stringify({ visitorId: "bot-1" }),
      }),
      { nowMs: BASE_NOW_MS },
    );
    expect(botRes.status).toBe(200);
    expect((await botRes.json()) as { ignored: boolean }).toMatchObject({ ignored: true });

    const browserUa =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";

    // 2. Real visitor from Pakistan (PK)
    const pk1 = await handleVisitPost(
      new Request("http://localhost/api/visit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "user-agent": browserUa,
          "cf-ipcountry": "PK",
          "cf-connecting-ip": "203.0.113.10",
        },
        body: JSON.stringify({ visitorId: "session-pk-1" }),
      }),
      { nowMs: BASE_NOW_MS },
    );
    expect((await pk1.json()) as { counted: boolean }).toMatchObject({ counted: true });

    // 3. Same session reloading does NOT inflate counts
    const pkReload = await handleVisitPost(
      new Request("http://localhost/api/visit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "user-agent": browserUa,
          "cf-ipcountry": "PK",
        },
        body: JSON.stringify({ visitorId: "session-pk-1" }),
      }),
      { nowMs: BASE_NOW_MS + 5000 },
    );
    expect((await pkReload.json()) as { counted: boolean }).toMatchObject({ counted: false });

    // 4. Real visitor from Hungary (HU)
    const hu1 = await handleVisitPost(
      new Request("http://localhost/api/visit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "user-agent": browserUa,
          "cf-ipcountry": "HU",
        },
        body: JSON.stringify({ visitorId: "session-hu-1" }),
      }),
      { nowMs: BASE_NOW_MS + 10_000 },
    );
    expect((await hu1.json()) as { counted: boolean }).toMatchObject({ counted: true });

    // 5. GET /api/metrics exposes deduplicated visitors & country names with zero raw IPs
    const metricsRes = await handleMetricsGet();
    const metricsText = await metricsRes.text();
    expect(metricsText).not.toContain("203.0.113.10");
    const metricsBody = JSON.parse(metricsText) as {
      metrics: {
        visitors: {
          uniqueVisitors: number;
          countries: { code: string; name: string; count: number }[];
        };
      };
    };
    expect(metricsBody.metrics.visitors.uniqueVisitors).toBe(2);
    expect(metricsBody.metrics.visitors.countries).toEqual([
      { code: "HU", name: "Hungary", count: 1 },
      { code: "PK", name: "Pakistan", count: 1 },
    ]);
  });

  it("recognizes LinkedIn Jobs URLs (slug, numeric, ?currentJobId=) and extracts real titles from career slugs like Computacenter", async () => {
    // 1. Computacenter career URL extracts exact role title from slug
    const sid1 = "job-url-computacenter";
    processBrainMessage({ sessionId: sid1, message: "START" });
    processBrainMessage({ sessionId: sid1, message: "Sara, LUMS, Careem" });
    const ccRes = processBrainMessage({
      sessionId: sid1,
      message:
        "https://careers.computacenter.com/hu/offer/sales-order-management-specialist/1b9bf629-effe-4a4e-a39f-574fa2c7b9f3?showApplicationForm=false",
    });
    expect(ccRes.replies[0]).toContain("Sales Order Management Specialist at Computacenter.");

    // 2. LinkedIn slug URL ("role-at-company-id") works instantly without even hitting network
    const liSlugRes = processBrainMessage({
      sessionId: sid1,
      message:
        "https://www.linkedin.com/jobs/view/sales-order-management-specialist-at-computacenter-4123456789/",
    });
    expect(liSlugRes.replies[0]).toContain("Sales Order Management Specialist at Computacenter.");

    // 3. LinkedIn ?currentJobId= URL resolves company & role via public LinkedIn page title and matches real Eaton insider!
    const eatonRef = registerReferrer(
      {
        verificationMethod: "linkedin",
        name: "Eaton Insider",
        linkedinUrl: "https://www.linkedin.com/in/eaton-li-test",
        company: "Eaton",
        schools: "LUMS",
        phone: "+36305557777",
      },
      BASE_NOW_MS,
    );
    if (!eatonRef.ok) throw new Error("setup failed");
    approvePendingReferrer(eatonRef.referrer.id, BASE_NOW_MS + 100);

    const mockLinkedInFetch: typeof fetch = async (input) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      expect(url).toBe("https://www.linkedin.com/jobs/view/4123456789/");
      return new Response(
        "<html><head><title>Eaton hiring Senior Product Manager in Budapest, Hungary | LinkedIn</title></head></html>",
        { status: 200, headers: { "Content-Type": "text/html" } },
      );
    };

    const liFetchRes = await handleBrainPost(
      new Request("http://localhost/api/brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sid1,
          message: "https://www.linkedin.com/jobs/collections/recommended/?currentJobId=4123456789",
        }),
      }),
      { fetchImpl: mockLinkedInFetch },
    );
    expect(liFetchRes.status).toBe(200);
    const liFetchBody = (await liFetchRes.json()) as { stage: string; replies: string[] };
    expect(liFetchBody.stage).toBe("awaiting_ask");
    expect(liFetchBody.replies[0]).toContain("Senior Product Manager at Eaton.");
    expect(liFetchBody.replies[1]).toContain("verified Eaton employee");

    // 4. LinkedIn auth-walled numeric URL gives a clear LinkedIn prompt and keeps URL when seeker replies role + company
    const blockedFetch: typeof fetch = async () =>
      new Response("<html><head><title>Sign In | LinkedIn</title></head></html>", { status: 200 });
    const sid2 = "job-url-li-wall";
    processBrainMessage({ sessionId: sid2, message: "START" });
    processBrainMessage({ sessionId: sid2, message: "Sara, LUMS, Careem" });
    const wallRes = await handleBrainPost(
      new Request("http://localhost/api/brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sid2,
          message: "https://www.linkedin.com/jobs/view/9988776655/",
        }),
      }),
      { fetchImpl: blockedFetch },
    );
    const wallBody = (await wallRes.json()) as { stage: string; replies: string[] };
    expect(wallBody.stage).toBe("awaiting_paste");
    expect(wallBody.replies[0]).toContain("I got your LinkedIn job link!");

    const followUp = processBrainMessage({
      sessionId: sid2,
      message: "Product Manager at Eaton",
    });
    expect(followUp.stage).toBe("awaiting_ask");
    expect(followUp.replies[0]).toContain("Product Manager at Eaton.");
  });

  it("extracts real skills from uploaded PDF CVs on /try (/api/brain), /api/profile (Gemini native PDF), and Linq iMessage attachments", async () => {
    const samplePdfBytes =
      "%PDF-1.4\n1 0 obj << /Type /Page >> endobj\nBT (Senior Operations Specialist at Systems Limited) Tj (Skills: SAP, Excel, Order Management, Customer Operations, Stakeholder Management) Tj ET\n%%EOF";
    const samplePdfBase64 = btoa(samplePdfBytes);

    // 1. /try PDF upload via POST /api/brain immediately evaluates against active Computacenter role
    const sid = "cv-try-pdf";
    await handleBrainPost(
      new Request("http://localhost/api/brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sid, message: "START" }),
      }),
    );
    await handleBrainPost(
      new Request("http://localhost/api/brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sid, message: "Ali, FAST NUCES, Systems Limited" }),
      }),
    );
    await handleBrainPost(
      new Request("http://localhost/api/brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sid,
          message:
            "https://careers.computacenter.com/hu/offer/sales-order-management-specialist/1b9bf629-effe-4a4e-a39f-574fa2c7b9f3",
        }),
      }),
    );

    const cvBrainRes = await handleBrainPost(
      new Request("http://localhost/api/brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sid,
          cvPdfBase64: samplePdfBase64,
          cvMimeType: "application/pdf",
          cvFileName: "ali-cv.pdf",
        }),
      }),
    );
    expect(cvBrainRes.status).toBe(200);
    const cvBrainBody = (await cvBrainRes.json()) as {
      cvExtracted: boolean;
      extractedSkills: string[];
      replies: string[];
      fitReport?: { score: number | null; role: string; company: string };
    };
    expect(cvBrainBody.cvExtracted).toBe(true);
    expect(cvBrainBody.extractedSkills).toContain("SAP");
    expect(cvBrainBody.extractedSkills).toContain("Order Management");
    expect(cvBrainBody.fitReport?.role).toBe("Sales Order Management Specialist");
    expect(cvBrainBody.fitReport?.company).toBe("Computacenter");
    expect(cvBrainBody.fitReport?.score).not.toBeNull();
    expect(cvBrainBody.replies[0]).toContain("Got your CV (ali-cv.pdf)");

    // 2. POST /api/profile passes PDF natively to Gemini 2.5 Flash inlineData when GEMINI_API_KEY is set
    let sawPdfInlineData = false;
    const mockGeminiPdfFetch: typeof fetch = async (_input, init) => {
      const bodyStr = String(init?.body ?? "");
      if (bodyStr.includes('"mimeType":"application/pdf"')) {
        sawPdfInlineData = true;
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      summary: "5 years leading B2B SaaS design systems and UX research at Careem.",
                      skills: ["Figma", "UX Research", "Design Systems"],
                      schools: ["LUMS"],
                      employers: ["Careem"],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const profileRes = await handleProfilePost(
      new Request("http://localhost/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: "+923007778899",
          cvPdfBase64: samplePdfBase64,
          cvFileName: "sara-resume.pdf",
        }),
      }),
      { apiKey: "test-gemini-key", fetchImpl: mockGeminiPdfFetch },
    );
    expect(profileRes.status).toBe(200);
    expect(sawPdfInlineData).toBe(true);
    const profBody = (await profileRes.json()) as {
      cvExtracted: boolean;
      extractionSource: string;
      extractedSkills: string[];
    };
    expect(profBody.cvExtracted).toBe(true);
    expect(profBody.extractionSource).toBe("ai_pdf");
    expect(profBody.extractedSkills).toContain("Figma");

    // 3. Linq iMessage webhook handles PDF-only attachment messages cleanly
    const linqPayload = {
      api_version: "v3",
      webhook_version: "2026-02-03",
      event_type: "message.received",
      event_id: "evt-cv-pdf-1",
      data: {
        chat: { id: "chat-cv-1", is_group: false },
        id: "evt-cv-pdf-1",
        direction: "inbound",
        sender_handle: { handle: "+36305552233", is_me: false, service: "iMessage" },
        parts: [
          {
            type: "media",
            url: "https://media.linqapp.com/files/maya-cv.pdf",
            mime_type: "application/pdf",
            filename: "maya-cv.pdf",
          },
        ],
      },
    };
    const parsedLinq = parseLinqWebhookPayload(linqPayload);
    expect(parsedLinq?.attachments?.[0]?.filename).toBe("maya-cv.pdf");

    const rawLinqBody = JSON.stringify(linqPayload);
    const whsec = "whsec_dm91Y2gtdGVzdC13ZWJob29rLXNlY3JldC0zMmJ5dGU=";
    const ts = String(Math.floor(BASE_NOW_MS / 1000));
    const sig = await computeStandardWebhookSignature(whsec, "wh-cv-1", ts, rawLinqBody);

    const repliesSent: string[] = [];
    const mockLinqPdfFetch: typeof fetch = async (input, init) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("media.linqapp.com")) {
        return new Response(samplePdfBytes, {
          status: 200,
          headers: { "Content-Type": "application/pdf" },
        });
      }
      if (url.includes("api.linqapp.com") && init?.body) {
        repliesSent.push(String(init.body));
      }
      return new Response("{}", { status: 200 });
    };

    const linqRes = await handleLinqWebhookPost(
      new Request("https://vouch-entry-arena.lovable.app/api/webhooks/linq", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "webhook-id": "wh-cv-1",
          "webhook-timestamp": ts,
          "webhook-signature": sig,
        },
        body: rawLinqBody,
      }),
      {
        webhookSecret: whsec,
        apiKey: "linq_test_key",
        fetchImpl: mockLinqPdfFetch,
        nowMs: BASE_NOW_MS,
      },
    );
    expect(linqRes.status).toBe(200);
    expect(repliesSent[0]).toContain("Got your CV (maya-cv.pdf)");
    expect(repliesSent[0]).toContain("SAP");
  });

  it("v0.5.5: blocks garbled ReportLab compressed PDF fallback, falls back across active Gemini models, accepts awaiting_paste + Personio links, and hides $5 PRO upsell", async () => {
    // 1. Compressed ReportLab PDF without readable text NEVER leaks "ReportLab" or garbled text when Gemini fails
    const compressedReportLabPdf =
      "%PDF-1.4\n1 0 obj << /Producer (ReportLab PDF Library - www.reportlab.com) /Author (anonymous) /Filter /FlateDecode >> stream\nx\x9c\xed\xbd\x07\x60\x1cI\x96%&\x7f\x81\x92\nendstream endobj\n%%EOF";
    const compressedBase64 = btoa(compressedReportLabPdf);

    const failingGeminiFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ error: { message: "Model unavailable" } }), { status: 404 });

    const garbledRes = await handleBrainPost(
      new Request("http://localhost/api/brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "v055-garbled",
          cvPdfBase64: compressedBase64,
          cvMimeType: "application/pdf",
          cvFileName: "compressed-cv.pdf",
        }),
      }),
      { aiApiKey: "test-key", fetchImpl: failingGeminiFetch },
    );
    expect(garbledRes.status).toBe(200);
    const garbledBody = (await garbledRes.json()) as {
      ok: boolean;
      cvExtracted: boolean;
      needsPaste?: boolean;
      replies: string[];
    };
    expect(garbledBody.ok).toBe(true);
    expect(garbledBody.cvExtracted).toBe(false);
    expect(garbledBody.needsPaste).toBe(true);
    expect(garbledBody.replies[0]).toContain("paste your CV text");
    expect(JSON.stringify(garbledBody)).not.toContain("ReportLab");

    // 2. Active Gemini model fallback: 1st model fails -> 2nd model succeeds with native application/pdf inlineData
    const triedModels: string[] = [];
    const fallbackGeminiFetch: typeof fetch = async (input, init) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      triedModels.push(url);
      if (triedModels.length === 1) {
        return new Response(JSON.stringify({ error: { message: "Not found" } }), { status: 404 });
      }
      expect(String(init?.body ?? "")).toContain('"mimeType":"application/pdf"');
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      summary:
                        "Senior frontend engineer shipping React, TypeScript, Tailwind CSS, and Jest apps.",
                      skills: ["React", "TypeScript", "Next.js", "Tailwind CSS", "Jest", "Figma"],
                      schools: ["BME"],
                      employers: ["Prezi"],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const aiPdfRes = await handleProfilePost(
      new Request("http://localhost/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: "+36301112222",
          cvPdfBase64: compressedBase64,
          cvFileName: "word-export.pdf",
        }),
      }),
      { apiKey: "test-key", fetchImpl: fallbackGeminiFetch },
    );
    expect(aiPdfRes.status).toBe(200);
    const aiPdfBody = (await aiPdfRes.json()) as {
      extractionSource: string;
      modelUsed?: string;
      extractedSkills: string[];
    };
    expect(triedModels.length).toBe(2);
    expect(aiPdfBody.extractionSource).toBe("ai_pdf");
    expect(aiPdfBody.modelUsed).toBe("gemini-3.8-flash");
    expect(aiPdfBody.extractedSkills).toContain("Tailwind CSS");
    expect(aiPdfBody.extractedSkills).toContain("Jest");

    // 3. Personio job links & awaiting_paste multi-line role + company + description ALWAYS work (never "That doesn't look like a job link")
    const sidPersonio = "v055-personio";
    processBrainMessage({ sessionId: sidPersonio, message: "START" });
    processBrainMessage({ sessionId: sidPersonio, message: "Sara, LUMS, Careem" });
    const personioRes = processBrainMessage({
      sessionId: sidPersonio,
      message: "https://celonis.jobs.personio.de/job/1234567",
    });
    expect(personioRes.replies[0]).toContain("Celonis");
    expect(personioRes.replies[0]).not.toContain("That doesn't look like a job link");

    // Unsupported link enters awaiting_paste, then pasted Role + Company + Description runs fit check cleanly
    const sidPaste = "v055-paste";
    processBrainMessage({ sessionId: sidPaste, message: "START" });
    processBrainMessage({ sessionId: sidPaste, message: "Sara, LUMS, Careem" });
    const unsupported = processBrainMessage({
      sessionId: sidPaste,
      message: "https://example-custom-portal.invalid/openings/99",
    });
    expect(unsupported.stage).toBe("awaiting_paste");

    const pastedJob = processBrainMessage({
      sessionId: sidPaste,
      message:
        "Senior Frontend Engineer\nComputacenter\nWe are looking for a frontend engineer with React, TypeScript, Tailwind CSS, and Jest experience.",
    });
    expect(pastedJob.replies[0]).not.toContain("That doesn't look like a job link");
    expect(pastedJob.replies[0]).toContain("Senior Frontend Engineer at Computacenter.");

    // 4. Paid PRO $5 upsell is removed from fit reports and free PRO text replies
    const tipsRes = processBrainMessage({ sessionId: sidPaste, message: "TIPS" });
    expect(tipsRes.replies[0]).not.toContain("$5");
    expect(tipsRes.replies[0]).not.toContain("Text PRO");
    if (tipsRes.fitReport) {
      const formatted = formatFitReportForText(tipsRes.fitReport);
      expect(formatted).not.toContain("$5");
      expect(formatted).not.toContain("Text PRO");
    }

    const freeProRes = processBrainMessage({ sessionId: "v055-free-pro", message: "PRO" });
    expect(freeProRes.replies[0]).toContain("coming soon");
    expect(freeProRes.replies[0]).not.toContain("$5");

    // 5. /api/profile preserves manually typed schools/employers/skills even when an attached PDF is unreadable
    const partialSaveRes = await handleProfilePost(
      new Request("http://localhost/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: "+36309991122",
          schools: "BME",
          employers: "Roche",
          skills: "Python, Data Analysis",
          cvPdfBase64: compressedBase64,
          cvFileName: "canva-export.pdf",
        }),
      }),
      { apiKey: "test-key", fetchImpl: failingGeminiFetch },
    );
    expect(partialSaveRes.status).toBe(200);
    const partialBody = (await partialSaveRes.json()) as {
      ok: boolean;
      saved: boolean;
      profileToken: string;
      cvExtracted: boolean;
      cvWarning?: string;
      skillsCount: number;
      schoolsCount: number;
      employersCount: number;
    };
    expect(partialBody.ok).toBe(true);
    expect(partialBody.saved).toBe(true);
    expect(partialBody.cvExtracted).toBe(false);
    expect(partialBody.cvWarning).toContain("paste your CV text");
    expect(partialBody.schoolsCount).toBe(1);
    expect(partialBody.employersCount).toBe(1);
    expect(partialBody.skillsCount).toBe(2);

    // Confirm the saved manual details actually persisted in store (via authenticated profileToken)
    const checkSaved = (await (
      await handleProfileGet(
        new Request(
          `http://localhost/api/profile?phone=%2B36309991122&token=${encodeURIComponent(partialBody.profileToken)}`,
        ),
      )
    ).json()) as {
      found: boolean;
      profile: { schools: string[]; employers: string[]; skills: string[] };
    };
    expect(checkSaved.found).toBe(true);
    expect(checkSaved.profile.schools).toContain("BME");
    expect(checkSaved.profile.employers).toContain("Roche");
    expect(checkSaved.profile.skills).toContain("Python");

    // Uploading ONLY an unreadable PDF with zero manual fields returns 400 + needsPaste
    const pdfOnlyFail = await handleProfilePost(
      new Request("http://localhost/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: "+36309991133",
          cvPdfBase64: compressedBase64,
          cvFileName: "canva-export.pdf",
        }),
      }),
      { apiKey: "test-key", fetchImpl: failingGeminiFetch },
    );
    expect(pdfOnlyFail.status).toBe(400);
    const pdfOnlyBody = (await pdfOnlyFail.json()) as { ok: boolean; needsPaste?: boolean };
    expect(pdfOnlyBody.ok).toBe(false);
    expect(pdfOnlyBody.needsPaste).toBe(true);
  });
});
