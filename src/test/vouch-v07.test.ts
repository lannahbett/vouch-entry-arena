import { beforeEach, describe, expect, it } from "vitest";
import {
  getFeedbackWidgetCopy,
  getLiveActivityCopy,
  getWalkthroughContent,
  getWelcomeTourContent,
} from "@/lib/i18n-content";
import { resolveJobMetadataFromUrl } from "@/lib/job-resolver";
import { resetRateLimitForTests } from "@/lib/rate-limit";
import { processBrainMessage, resetEngineStateForTests } from "@/lib/vouch-engine";
import {
  getVerifiedReferrerByPhone,
  normalizePhone,
  registerReferrer,
  resetStoreForTests,
  verifyReferrerWorkEmail,
} from "@/lib/vouch-store";
import { handleCompaniesGet } from "@/routes/api/companies";
import { handleReferralHandoffGet } from "@/routes/api/referrals/handoff";
import {
  handleReferrersApproveGet,
  handleReferrersApprovePost,
} from "@/routes/api/referrers/approve";
import { handleReferrersPost } from "@/routes/api/referrers/index";

const TEST_ADMIN_SECRET = "vouch_admin_secret_test_070";

describe("v0.7 quality, insider loop fixes, waiting queue & security hardening", () => {
  beforeEach(() => {
    resetEngineStateForTests();
    resetStoreForTests();
    resetRateLimitForTests();
  });

  it("breaks the REFER -> FLAG dead-end loop and never shows confusing 'insider mode' jargon", () => {
    const sid = "loop-fix-session";
    const r1 = processBrainMessage({
      sessionId: sid,
      seekerPhone: "+36705411424",
      channel: "linq",
      message: "REFER",
    });
    expect(r1.activeRole).toBe("referrer");
    expect(r1.replies[0]).toContain("DEMO");

    const r2 = processBrainMessage({
      sessionId: sid,
      seekerPhone: "+36705411424",
      channel: "linq",
      message: "FLAG",
    });
    expect(r2.replies[0]).not.toContain("You're in insider mode");
    expect(r2.replies[0]).toContain("no active candidate request");
    expect(r2.replies[0]).toContain("QUEUE");
    expect(r2.replies[0]).toContain("DEMO");
    expect(r2.replies[0]).toContain("SEEK");
  });

  it("lets any referrer practice a full DEMO -> FLAG referral card without sending anything real", () => {
    const sid = "demo-practice-session";
    const demoRes = processBrainMessage({
      sessionId: sid,
      seekerPhone: "+36705411424",
      channel: "linq",
      message: "DEMO",
    });
    expect(demoRes.stage).toBe("sent");
    expect(demoRes.replies[0]).toContain("practice candidate card");
    expect(demoRes.replies[0]).toContain("YES");
    expect(demoRes.replies[0]).toContain("FLAG");

    const flagRes = processBrainMessage({
      sessionId: sid,
      seekerPhone: "+36705411424",
      channel: "linq",
      message: "FLAG",
    });
    expect(flagRes.stage).toBe("flagged");
    expect(flagRes.replies[0]).toContain("Talent Sourcing");
  });

  it("queues unmatched seekers and lets a verified insider pull & approve them via QUEUE -> YES", () => {
    // 1. Seeker checks a Roche role BEFORE any Roche insider exists
    const seekerSid = "seeker-roche-1";
    processBrainMessage({
      sessionId: seekerSid,
      seekerPhone: "+923001112233",
      channel: "linq",
      message: "START",
    });
    processBrainMessage({
      sessionId: seekerSid,
      seekerPhone: "+923001112233",
      channel: "linq",
      message: "Ayesha, LUMS, Careem",
    });
    const unmatched = processBrainMessage({
      sessionId: seekerSid,
      seekerPhone: "+923001112233",
      channel: "linq",
      message: "Clinical Data Analyst at Roche — Python, SQL, clinical trials",
    });
    expect(unmatched.replies[0]).toContain("Roche");

    // 2. Later, a Roche employee verifies
    const reg = registerReferrer({
      name: "Klara",
      email: "klara@roche.com",
      company: "Roche",
      schools: "LUMS, BME",
      phone: "+36309998877",
    });
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;
    verifyReferrerWorkEmail(reg.referrer.id, reg.referrer.verifyCode);

    // 3. Klara texts QUEUE -> immediately pulls Ayesha's waiting request
    const refSid = "referrer-roche-1";
    const queueRes = processBrainMessage({
      sessionId: refSid,
      seekerPhone: "+36309998877",
      channel: "linq",
      message: "QUEUE",
    });
    expect(queueRes.replies[0]).toContain("Found 1 waiting candidate");
    expect(queueRes.replies[0]).toContain("Roche");
    expect(queueRes.replies[0]).toContain("LUMS");

    // 4. Klara replies YES -> resolves the real pending request and produces consent-gated handoff link
    const yesRes = processBrainMessage({
      sessionId: refSid,
      seekerPhone: "+36309998877",
      channel: "linq",
      message: "YES",
    });
    expect(yesRes.replies[0]).toContain("/api/referrals/handoff?token=");
    expect(yesRes.seekerNotification).toContain("Roche");
  });

  it("normalizes European 00-prefixed phone numbers and restores verified referrer after STOP -> START", () => {
    expect(normalizePhone("0036 70 541 1424")).toBe("+36705411424");

    const reg = registerReferrer({
      name: "Lannara",
      email: "lannara@eaton.com",
      company: "Eaton",
      schools: "ELTE",
      phone: "0036 70 541 1424",
    });
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;
    verifyReferrerWorkEmail(reg.referrer.id, reg.referrer.verifyCode);
    expect(getVerifiedReferrerByPhone("+36705411424")?.name).toBe("Lannara");

    const sid = "optout-optin-session";
    processBrainMessage({
      sessionId: sid,
      seekerPhone: "+36705411424",
      channel: "linq",
      message: "STOP",
    });
    expect(getVerifiedReferrerByPhone("+36705411424")).toBeUndefined();

    const resumed = processBrainMessage({
      sessionId: sid,
      seekerPhone: "+36705411424",
      channel: "linq",
      message: "START",
    });
    expect(getVerifiedReferrerByPhone("+36705411424")?.name).toBe("Lannara");
    expect(resumed.activeRole).toBe("referrer");
    expect(resumed.replies[0]).toContain(
      "Welcome back, Lannara! You are active as an insider for Eaton.",
    );
  });

  it("protects /api/referrers/approve and activates or rejects pending LinkedIn referrers", async () => {
    // Sign up two LinkedIn referrers (both start as pending_review)
    const signUp1 = await handleReferrersPost(
      new Request("https://vouch-entry-arena.lovable.app/api/referrers", {
        method: "POST",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": "198.51.100.10" },
        body: JSON.stringify({
          name: "Mate",
          company: "Roche",
          phone: "+36301112222",
          verificationMethod: "linkedin",
          linkedinUrl: "https://linkedin.com/in/mate-roche",
          schools: "BME",
        }),
      }),
    );
    const body1 = (await signUp1.json()) as {
      referrerId: string;
      verified: boolean;
      status: string;
    };
    expect(signUp1.status).toBe(201);
    expect(body1.verified).toBe(false);
    expect(body1.status).toBe("pending_review");

    const signUp2 = await handleReferrersPost(
      new Request("https://vouch-entry-arena.lovable.app/api/referrers", {
        method: "POST",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": "198.51.100.11" },
        body: JSON.stringify({
          name: "Spam User",
          company: "FakeCorp",
          phone: "+36309990000",
          verificationMethod: "linkedin",
          linkedinUrl: "https://linkedin.com/in/spam-user",
        }),
      }),
    );
    const body2 = (await signUp2.json()) as { referrerId: string };

    // Unauthenticated GET -> 401
    const unauth = await handleReferrersApproveGet(
      new Request("https://vouch-entry-arena.lovable.app/api/referrers/approve", {
        headers: { "cf-connecting-ip": "198.51.100.12" },
      }),
      { adminSecret: TEST_ADMIN_SECRET },
    );
    expect(unauth.status).toBe(401);

    // Wrong secret -> 401
    const wrong = await handleReferrersApproveGet(
      new Request("https://vouch-entry-arena.lovable.app/api/referrers/approve", {
        headers: {
          Authorization: "Bearer wrong_secret",
          "cf-connecting-ip": "198.51.100.12",
        },
      }),
      { adminSecret: TEST_ADMIN_SECRET },
    );
    expect(wrong.status).toBe(401);

    // Valid Bearer secret -> lists both pending referrers without leaking phone numbers
    const listRes = await handleReferrersApproveGet(
      new Request("https://vouch-entry-arena.lovable.app/api/referrers/approve", {
        headers: {
          Authorization: `Bearer ${TEST_ADMIN_SECRET}`,
          "cf-connecting-ip": "198.51.100.12",
        },
      }),
      { adminSecret: TEST_ADMIN_SECRET },
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      ok: boolean;
      count: number;
      pending: { id: string; company: string; phone?: string }[];
    };
    expect(listBody.count).toBe(2);
    expect(listBody.pending[0]?.phone).toBeUndefined();

    // Approve Mate -> sends Linq text and publishes Roche on /api/companies
    const smsCalls: string[] = [];
    const mockFetch: typeof fetch = async (_input, init) => {
      smsCalls.push(String(init?.body ?? ""));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };
    const approveRes = await handleReferrersApprovePost(
      new Request("https://vouch-entry-arena.lovable.app/api/referrers/approve", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${TEST_ADMIN_SECRET}`,
          "cf-connecting-ip": "198.51.100.12",
        },
        body: JSON.stringify({ referrerId: body1.referrerId, action: "approve" }),
      }),
      { adminSecret: TEST_ADMIN_SECRET, apiKey: "test-linq-key", fetchImpl: mockFetch },
    );
    expect(approveRes.status).toBe(200);
    const approveBody = (await approveRes.json()) as { approved: boolean; notified: boolean };
    expect(approveBody.approved).toBe(true);
    expect(approveBody.notified).toBe(true);
    expect(smsCalls.length).toBe(1);
    expect(smsCalls[0]).toContain("Roche");

    const companiesRes = await handleCompaniesGet();
    const companiesBody = (await companiesRes.json()) as {
      companies: { name: string }[];
      source: string;
    };
    expect(companiesBody.source).toBe("live");
    expect(companiesBody.companies.some((c) => c.name === "Roche")).toBe(true);
    expect(companiesBody.companies.some((c) => c.name === "FakeCorp")).toBe(false);

    // Reject FakeCorp -> deletes pending record cleanly
    const rejectRes = await handleReferrersApprovePost(
      new Request("https://vouch-entry-arena.lovable.app/api/referrers/approve", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${TEST_ADMIN_SECRET}`,
          "cf-connecting-ip": "198.51.100.12",
        },
        body: JSON.stringify({ referrerId: body2.referrerId, action: "reject" }),
      }),
      { adminSecret: TEST_ADMIN_SECRET },
    );
    expect(rejectRes.status).toBe(200);
    const afterList = (await (
      await handleReferrersApproveGet(
        new Request("https://vouch-entry-arena.lovable.app/api/referrers/approve", {
          headers: {
            Authorization: `Bearer ${TEST_ADMIN_SECRET}`,
            "cf-connecting-ip": "198.51.100.12",
          },
        }),
        { adminSecret: TEST_ADMIN_SECRET },
      )
    ).json()) as { count: number };
    expect(afterList.count).toBe(0);
  });

  it("rate-limits rapid referral handoff token brute-force lookups with 429", async () => {
    let lastStatus = 200;
    for (let i = 0; i < 31; i++) {
      const res = await handleReferralHandoffGet(
        new Request(`https://vouch-entry-arena.lovable.app/api/referrals/handoff?token=bad-${i}`, {
          headers: { "cf-connecting-ip": "203.0.113.77" },
        }),
      );
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });

  it("keeps full iMessage / /try conversations localized end-to-end in PT-BR and Spanish", () => {
    // Brazilian Portuguese end-to-end flow: Olá -> profile -> job link -> PEDIR -> SIM
    const ptSid = "pt-e2e-flow";
    const pt1 = processBrainMessage({ sessionId: ptSid, message: "Olá" });
    expect(pt1.replies[0]).toContain("Vouch");
    expect(pt1.replies[0]).toContain("nome");

    const pt2 = processBrainMessage({ sessionId: ptSid, message: "Sara, LUMS, Careem" });
    expect(pt2.replies[0]).toContain("Obrigado, Sara");

    const pt3 = processBrainMessage({
      sessionId: ptSid,
      message: "https://careers.acme.com/jobs/123",
    });
    expect(pt3.replies[0]).toContain("Pontos fortes");
    expect(pt3.replies[1]).toContain("Ótima notícia");

    const pt4 = processBrainMessage({ sessionId: ptSid, message: "PEDIR" });
    expect(pt4.stage).toBe("sent");
    expect(pt4.replies[0]).toContain("Seu pedido de indicação foi enviado");

    const pt5 = processBrainMessage({ sessionId: ptSid, message: "SIM", role: "referrer" });
    expect(pt5.stage).toBe("referred");
    expect(pt5.replies[0]).toContain("Obrigado por ajudar");
    expect(pt5.replies[1]).toContain("aceitou indicar você");

    // Spanish end-to-end flow: Hola -> profile -> job link -> PEDIR -> SÍ
    const esSid = "es-e2e-flow";
    const es1 = processBrainMessage({ sessionId: esSid, message: "Hola" });
    expect(es1.replies[0]).toContain("nombre");

    const es2 = processBrainMessage({ sessionId: esSid, message: "Sara, LUMS, Careem" });
    expect(es2.replies[0]).toContain("Gracias, Sara");

    const es3 = processBrainMessage({
      sessionId: esSid,
      message: "https://careers.acme.com/jobs/123",
    });
    expect(es3.replies[0]).toContain("Puntos fuertes");
    expect(es3.replies[1]).toContain("Excelente noticia");

    const es4 = processBrainMessage({ sessionId: esSid, message: "PEDIR" });
    expect(es4.stage).toBe("sent");
    expect(es4.replies[0]).toContain("Tu solicitud de referencia fue enviada");

    const es5 = processBrainMessage({ sessionId: esSid, message: "SÍ", role: "referrer" });
    expect(es5.stage).toBe("referred");
    expect(es5.replies[0]).toContain("Gracias por ayudar");
  });

  it("provides complete localized UI copy for Welcome Tour, Walkthrough, Live Activity, and Feedback", () => {
    expect(getWelcomeTourContent("pt-BR").title).toContain("Boas-vindas");
    expect(getWelcomeTourContent("es").steps.length).toBe(5);
    expect(getWalkthroughContent("pt-BR").heading).toBe("Quem é você?");
    expect(getWalkthroughContent("es").heading).toBe("¿Cuál es tu perfil?");
    expect(getLiveActivityCopy("pt-BR").uniqueVisitors).toBe("Visitantes únicos");
    expect(getFeedbackWidgetCopy("pt-BR").trigger).toBe("Enviar feedback");
    expect(getFeedbackWidgetCopy("es").trigger).toBe("Enviar comentarios");
  });

  it("v0.7.2: resolves built-in Acme demo link without live fetch, guides ASK/TIPS before job, and answers no-reply/no-match after ASK", async () => {
    const meta = await resolveJobMetadataFromUrl("https://careers.acme.com/jobs/123");
    expect(meta.title).toBe("Product Designer");
    expect(meta.company).toBe("Acme");
    expect(meta.notFound).toBeUndefined();

    const sid = "v072-feedback-fixes";
    processBrainMessage({ sessionId: sid, message: "START" });
    processBrainMessage({ sessionId: sid, message: "Sara, LUMS, Careem" });

    // Tapping ASK before sending a job link gives clear guidance (not "That doesn't look like a job link")
    const earlyAsk = processBrainMessage({ sessionId: sid, message: "ASK" });
    expect(earlyAsk.replies[0]).not.toContain("That doesn't look like a job link");
    expect(earlyAsk.replies[0]).toContain("Send a job link");

    // Now send demo job link and ASK
    processBrainMessage({
      sessionId: sid,
      message: "https://careers.acme.com/jobs/123",
      ...(meta.title ? { resolvedJobTitle: meta.title } : {}),
      ...(meta.company ? { resolvedJobCompany: meta.company } : {}),
    });
    const sent = processBrainMessage({ sessionId: sid, message: "ASK" });
    expect(sent.stage).toBe("sent");

    // Asking "what happens if no insider replies?" stays in stage "sent" and explains 48h follow-up
    const noReply = processBrainMessage({
      sessionId: sid,
      message: "what happens if no insider replies?",
    });
    expect(noReply.stage).toBe("sent");
    expect(noReply.replies[0]).toContain("48 hours");
    expect(noReply.replies[0]).toContain("reminder");

    // Asking "What if there is no match for my company?" explains Fit Card + waiting queue + /companies
    const noMatch = processBrainMessage({
      sessionId: sid,
      message: "What if there is no match for my company?",
    });
    expect(noMatch.stage).toBe("sent");
    expect(noMatch.replies[0]).toContain("waiting queue");
    expect(noMatch.replies[0]).toContain("/companies");
  });
});
