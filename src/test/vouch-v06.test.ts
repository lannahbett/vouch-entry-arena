import { beforeEach, describe, expect, it } from "vitest";
import { resetFitCardsForTests } from "@/lib/fit-cards";
import { processBrainMessage, resetEngineStateForTests } from "@/lib/vouch-engine";
import { handleBrainPost } from "@/routes/api/brain";
import { handleFitCardActionPost, handleFitCardGet } from "@/routes/api/fit-cards/$id";
import { handleFitCardsPost } from "@/routes/api/fit-cards";
import { handleReferrersPost } from "@/routes/api/referrers";

describe("Vouch v0.6: Compliance-First Talent Sourcing, Referrer Guard, and Shareable Anonymized Fit Cards", () => {
  beforeEach(() => {
    resetEngineStateForTests();
    resetFitCardsForTests();
  });

  it("routes internal HR, recruiters, and Talent Sourcers on POST /api/referrers to /employers for enterprise compliance", async () => {
    const hrRes = await handleReferrersPost(
      new Request("http://localhost/api/referrers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Clara",
          email: "clara@roche.com",
          company: "Roche",
          phone: "+41791112233",
          roleType: "talent_sourcer",
        }),
      }),
    );
    expect(hrRes.status).toBe(200);
    const hrBody = (await hrRes.json()) as {
      ok: boolean;
      complianceRedirect: boolean;
      redirectTo: string;
      message: string;
    };
    expect(hrBody.ok).toBe(true);
    expect(hrBody.complianceRedirect).toBe(true);
    expect(hrBody.redirectTo).toBe("/employers");
    expect(hrBody.message).toContain("Talent Sourcing");

    // Regular non-HR employees still register normally
    const empRes = await handleReferrersPost(
      new Request("http://localhost/api/referrers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "David",
          linkedinUrl: "https://www.linkedin.com/in/david-roche-eng",
          company: "Roche",
          schools: "ETH Zurich",
          phone: "+41794445566",
          roleType: "employee",
        }),
      }),
    );
    expect(empRes.status).toBe(201);
    const empBody = (await empRes.json()) as { ok: boolean; verified: boolean; company: string };
    expect(empBody.ok).toBe(true);
    expect(empBody.verified).toBe(true);
    expect(empBody.company).toBe("Roche");
  });

  it("creates zero-PII Shareable Anonymized Fit Cards, persists across cold Worker isolates, and records Guest Insider FLAG / YES actions", async () => {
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

    const createRes = await handleFitCardsPost(
      new Request("http://localhost/api/fit-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "Regulatory Affairs Specialist",
          company: "Roche",
          school: "ETH Zurich",
          employer: "Novartis",
          seekerName: "Amina SecretName",
          skills: ["Regulatory Affairs", "GCP", "Clinical Trials"],
          score: 86,
          source: "ai",
          strengths: [
            {
              title: "Clinical compliance depth",
              detail: "Amina SecretName led EMA submissions (amina@secret.io, +41790001122).",
            },
          ],
          improvements: [
            { title: "Roche therapeutic area focus", detail: "Highlight oncology trial metrics." },
          ],
          cvSuggestion: {
            before: "Supported regulatory filings.",
            after: "Prepared 4 EMA regulatory dossiers with zero major audit findings.",
            action: "Quantify filing outcomes in bullet #1.",
          },
        }),
      }),
      storageDeps,
    );
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as {
      ok: boolean;
      id: string;
      shareUrl: string;
      card: { id: string; role: string; company: string; flagCount: number; yesCount: number };
    };
    expect(createdBody.ok).toBe(true);
    expect(createdBody.shareUrl).toBe(
      `https://vouch-entry-arena.lovable.app/card/${createdBody.id}`,
    );

    // Wipe local memory to prove cold Cloudflare Worker hydration works and ZERO PII leaked!
    resetFitCardsForTests();
    const getRes = await handleFitCardGet(createdBody.id, storageDeps);
    expect(getRes.status).toBe(200);
    const rawCardText = await getRes.text();
    expect(rawCardText).not.toContain("Amina SecretName");
    expect(rawCardText).not.toContain("amina@secret.io");
    expect(rawCardText).not.toContain("+41790001122");
    expect(rawCardText).toContain("Regulatory Affairs Specialist");
    expect(rawCardText).toContain("Roche");

    // Guest Insider taps FLAG (zero personal endorsement -> Talent Sourcing)
    const flagRes = await handleFitCardActionPost(
      createdBody.id,
      new Request(`http://localhost/api/fit-cards/${createdBody.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "FLAG" }),
      }),
      storageDeps,
    );
    expect(flagRes.status).toBe(200);
    const flagBody = (await flagRes.json()) as {
      ok: boolean;
      action: string;
      message: string;
      card: { flagCount: number; yesCount: number };
    };
    expect(flagBody.action).toBe("FLAG");
    expect(flagBody.message).toContain("Talent Sourcing");
    expect(flagBody.message).toContain("zero personal endorsement");
    expect(flagBody.card.flagCount).toBe(1);

    // Guest Insider taps YES (official company portal + keep 100% referral bonus)
    const yesRes = await handleFitCardActionPost(
      createdBody.id,
      new Request(`http://localhost/api/fit-cards/${createdBody.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "YES" }),
      }),
      storageDeps,
    );
    expect(yesRes.status).toBe(200);
    const yesBody = (await yesRes.json()) as {
      message: string;
      card: { flagCount: number; yesCount: number };
    };
    expect(yesBody.message).toContain("official referral portal");
    expect(yesBody.message).toContain("100%");
    expect(yesBody.card.yesCount).toBe(1);
  });

  it("auto-generates a Shareable Fit Card link when a seeker checks a company with zero registered insiders yet, and aligns REFER/HIRE copy with Talent Sourcing", async () => {
    const sid = "v06-roche-coldstart";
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
        body: JSON.stringify({ sessionId: sid, message: "Sara, ETH Zurich, Novartis" }),
      }),
    );

    const jobRes = await handleBrainPost(
      new Request("http://localhost/api/brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sid,
          message: "Regulatory Affairs Specialist at Roche",
        }),
      }),
    );
    expect(jobRes.status).toBe(200);
    const jobBody = (await jobRes.json()) as {
      stage: string;
      fitCardUrl?: string;
      replies: string[];
    };
    expect(jobBody.stage).toBe("awaiting_job");
    expect(jobBody.fitCardUrl).toMatch(
      /^https:\/\/vouch-entry-arena\.lovable\.app\/card\/[a-z0-9]+$/i,
    );
    expect(jobBody.replies[0]).toContain(jobBody.fitCardUrl ?? "");
    expect(jobBody.replies[0]).toContain("Talent Sourcer");

    // Verify REFER and HIRE copy highlight employer bonuses + in-house Talent Sourcers (no recruitment agencies)
    const referMsg = processBrainMessage({ sessionId: "v06-copy-ref", message: "REFER" });
    expect(referMsg.replies[0]).toContain("referral bonus");
    expect(referMsg.replies[0]).toContain("FLAG");
    expect(referMsg.replies[0]).toContain("Talent Sourcing");

    const hireMsg = processBrainMessage({ sessionId: "v06-copy-hire", message: "HIRE" });
    expect(hireMsg.replies[0]).toContain("Talent Sourcers");
    expect(hireMsg.replies[0]).toContain("$49");
    expect((hireMsg.replies[0] ?? "").toLowerCase()).not.toContain("agency");
    expect((hireMsg.replies[0] ?? "").toLowerCase()).not.toContain("agencies");
  });
});
