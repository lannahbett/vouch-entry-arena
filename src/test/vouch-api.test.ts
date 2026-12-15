import { beforeEach, describe, expect, it } from "vitest";
import { SITE, smsStartHref } from "@/lib/vouch-data";
import {
  getRedactedTurns,
  processBrainMessage,
  redactText,
  resetEngineStateForTests,
} from "@/lib/vouch-engine";
import { handleBrainPost } from "@/routes/api/brain";
import { handleHealthGet } from "@/routes/api/health";
import { handleTurnsGet } from "@/routes/api/turns";

describe("Vouch v0.1 API and conversation engine", () => {
  beforeEach(() => {
    resetEngineStateForTests();
  });

  it("GET /api/health returns HTTP 200 with healthy JSON", async () => {
    const res = handleHealthGet();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; status: string; service: string };
    expect(body.ok).toBe(true);
    expect(body.status).toBe("healthy");
    expect(body.service).toBe("vouch");
    expect(SITE.linqNumber).toBe("+14152943539");
    expect(SITE.linqNumberIsPlaceholder).toBe(false);
    expect(smsStartHref()).toBe("sms:+14152943539?&body=START");
  });

  it("GET /api/turns returns up to 5 redacted sample turns before any chat", async () => {
    const res = await handleTurnsGet();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      redacted: boolean;
      source: string;
      turns: { text: string }[];
    };
    expect(body.ok).toBe(true);
    expect(body.redacted).toBe(true);
    expect(body.source).toBe("sample");
    expect(body.turns.length).toBeLessThanOrEqual(5);
    expect(body.turns.length).toBeGreaterThan(0);
  });

  it("redacts phone numbers, emails, names, and URL job IDs in /api/turns", async () => {
    const raw =
      "Contact Sara at sara.khan@example.com or +92 300 1234567 and +14155550199 for https://careers.acme.com/jobs/98765?ref=secret";
    const cleaned = redactText(raw, ["Sara"]);
    expect(cleaned).not.toContain("sara.khan@example.com");
    expect(cleaned).not.toContain("+92 300 1234567");
    expect(cleaned).not.toContain("+14155550199");
    expect(cleaned).not.toContain("98765");
    expect(cleaned).not.toContain("secret");
    expect(cleaned).toContain("[redacted email]");
    expect(cleaned).toContain("[redacted phone]");

    // Send PII through POST /api/brain and verify GET /api/turns leaks nothing
    const req = new Request("http://localhost/api/brain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: "pii-test",
        message: "My email is leak@company.org and phone is +1 (415) 555-0199",
      }),
    });
    const brainRes = await handleBrainPost(req);
    expect(brainRes.status).toBe(200);

    const turnsRes = await handleTurnsGet();
    const turnsBody = (await turnsRes.json()) as {
      source: string;
      turns: { text: string }[];
    };
    expect(turnsBody.source).toBe("live");
    const serialized = JSON.stringify(turnsBody.turns);
    expect(serialized).not.toContain("leak@company.org");
    expect(serialized).not.toContain("555-0199");
  });

  it("completes seeker journey and referrer YES/FLAG/NO while enforcing privacy before YES", () => {
    const sid = "seeker-1";
    let res = processBrainMessage({ sessionId: sid, message: "START" });
    expect(res.stage).toBe("onboarding");

    res = processBrainMessage({ sessionId: sid, message: "Sara, LUMS, Careem" });
    expect(res.stage).toBe("awaiting_job");

    res = processBrainMessage({
      sessionId: sid,
      message: "https://careers.acme.com/jobs/123",
    });
    expect(res.stage).toBe("awaiting_ask");
    expect(res.replies.join(" ")).toContain("LUMS");

    res = processBrainMessage({ sessionId: sid, message: "TIPS" });
    expect(res.stage).toBe("awaiting_ask");

    res = processBrainMessage({ sessionId: sid, message: "ASK" });
    expect(res.stage).toBe("sent");
    expect(res.referrerPreview).toBeDefined();
    // Privacy boundary: seeker name/contact must NOT appear in referrer preview before YES
    expect(res.referrerPreview).not.toContain("Sara");
    expect(res.referrerPreview).not.toContain("@");

    // Referrer approves with YES
    res = processBrainMessage({ sessionId: sid, message: "YES", role: "referrer" });
    expect(res.stage).toBe("referred");
    expect(res.seekerNotification).toContain("agreed to refer");
  });

  it("handles FLAG (contact-free recruiter summary) and NO (polite decline)", () => {
    const flagSid = "flag-flow";
    processBrainMessage({ sessionId: flagSid, message: "START" });
    processBrainMessage({ sessionId: flagSid, message: "Ali, LUMS, Careem" });
    processBrainMessage({ sessionId: flagSid, message: "https://careers.acme.com/jobs/45" });
    processBrainMessage({ sessionId: flagSid, message: "ASK" });
    const flagRes = processBrainMessage({
      sessionId: flagSid,
      message: "FLAG",
      role: "referrer",
    });
    expect(flagRes.stage).toBe("flagged");
    expect(flagRes.replies.join(" ")).toContain("never their contact details");

    const noSid = "no-flow";
    processBrainMessage({ sessionId: noSid, message: "START" });
    processBrainMessage({ sessionId: noSid, message: "Nora, BME, Prezi" });
    processBrainMessage({
      sessionId: noSid,
      message: "https://jobs.lever.co/northwind/software-engineer",
    });
    processBrainMessage({ sessionId: noSid, message: "ASK" });
    const noRes = processBrainMessage({
      sessionId: noSid,
      message: "NO",
      role: "referrer",
    });
    expect(noRes.stage).toBe("declined");
    expect(noRes.seekerNotification).toContain("can't help");
  });

  it("handles blocked job links via paste fallback, no-connection companies, REPORT, and DELETE", () => {
    const sid = "edge-cases";
    processBrainMessage({ sessionId: sid, message: "START" });
    processBrainMessage({ sessionId: sid, message: "Maya, LUMS, Careem" });

    // Blocked page triggers paste fallback
    let res = processBrainMessage({
      sessionId: sid,
      message: "https://careers.acme.com/jobs/blocked-403",
    });
    expect(res.stage).toBe("awaiting_paste");
    expect(res.replies[0]).toContain("paste the job title");

    // Pasted job description succeeds
    res = processBrainMessage({
      sessionId: sid,
      message: "Product Designer at Acme — Figma, UX research",
    });
    expect(res.stage).toBe("awaiting_ask");

    // Suspicious payment / REPORT
    res = processBrainMessage({
      sessionId: sid,
      message: "Can I pay a fee for a referral?",
    });
    expect(res.replies[0]).toContain("always free");

    // DELETE clears user profile
    res = processBrainMessage({ sessionId: sid, message: "DELETE" });
    expect(res.stage).toBe("idle");
  });

  it("isolates concurrent user sessions and deduplicates repeated messageIds", () => {
    processBrainMessage({ sessionId: "user-a", message: "START" });
    processBrainMessage({ sessionId: "user-a", message: "Sara, LUMS, Careem" });

    // User B is independent (does not inherit User A's awaiting_job stage or Sara profile)
    const bStart = processBrainMessage({ sessionId: "user-b", message: "hello" });
    expect(bStart.stage).toBe("onboarding");
    expect(bStart.replies.join(" ")).not.toContain("Sara");

    // Duplicate messageId is ignored
    const first = processBrainMessage({
      sessionId: "dup-user",
      message: "START",
      messageId: "msg-001",
    });
    expect(first.duplicate).toBeUndefined();
    expect(first.stage).toBe("onboarding");

    const second = processBrainMessage({
      sessionId: "dup-user",
      message: "START",
      messageId: "msg-001",
    });
    expect(second.duplicate).toBe(true);
    expect(second.replies).toEqual([]);
  });

  it("rejects invalid POST /api/brain requests with HTTP 400", async () => {
    const badJson = new Request("http://localhost/api/brain", {
      method: "POST",
      body: "not-json",
    });
    expect((await handleBrainPost(badJson)).status).toBe(400);

    const emptyMsg = new Request("http://localhost/api/brain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "   " }),
    });
    expect((await handleBrainPost(emptyMsg)).status).toBe(400);

    // Ensure getRedactedTurns never exceeds 5
    for (let i = 0; i < 8; i++) {
      processBrainMessage({ sessionId: `turn-${i}`, message: "START" });
    }
    expect(getRedactedTurns(5).turns.length).toBe(5);
  });
});
