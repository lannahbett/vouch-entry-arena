import { beforeEach, describe, expect, it } from "vitest";
import { processBrainMessage, resetEngineStateForTests } from "@/lib/vouch-engine";

describe("Vouch free-text conversational handling", () => {
  beforeEach(() => {
    resetEngineStateForTests();
  });

  it("auto-starts on a natural greeting and handles multi-message onboarding", () => {
    const sid = "multi-msg";
    let res = processBrainMessage({ sessionId: sid, message: "Hey!" });
    expect(res.stage).toBe("onboarding");

    res = processBrainMessage({ sessionId: sid, message: "Ali" });
    expect(res.stage).toBe("onboarding");
    expect(res.replies[0]).toContain("Ali");

    res = processBrainMessage({ sessionId: sid, message: "LUMS" });
    expect(res.stage).toBe("onboarding");
    expect(res.replies[0]).toContain("LUMS");

    res = processBrainMessage({ sessionId: sid, message: "Careem" });
    expect(res.stage).toBe("awaiting_job");
    expect(res.replies[0]).toContain("Thanks, Ali");
  });

  it("handles a full natural intro sentence in a single text and inline job links", () => {
    const sid = "natural-intro";
    let res = processBrainMessage({
      sessionId: sid,
      message: "Hi I'm Maya, I graduated from ELTE and worked at Prezi",
    });
    expect(res.stage).toBe("awaiting_job");
    expect(res.replies[0]).toContain("Maya");

    // Job link wrapped inside a natural sentence
    res = processBrainMessage({
      sessionId: sid,
      message:
        "Can you check this opening for me? https://careers.northwindlabs.com/jobs/software-engineer thanks!",
    });
    expect(res.stage).toBe("awaiting_ask");
    expect(res.replies.join(" ")).toContain("Northwind Labs");

    // Natural TIPS question
    res = processBrainMessage({ sessionId: sid, message: "how do I improve my fit?" });
    expect(res.stage).toBe("awaiting_ask");
    expect(res.replies[0]).toContain("3 strengths:");
    expect(res.replies[0]).toContain("1 CV suggestion:");

    // Natural ASK phrase
    res = processBrainMessage({ sessionId: sid, message: "sounds good, go ahead and send it!" });
    expect(res.stage).toBe("sent");
  });

  it("auto-starts on a job link from idle, collects onboarding, and evaluates the saved link automatically", () => {
    const sid = "link-first";
    let res = processBrainMessage({
      sessionId: sid,
      message: "https://careers.acme.com/jobs/123",
    });
    expect(res.stage).toBe("onboarding");
    expect(res.replies[0]).toContain("Got your job link");

    res = processBrainMessage({
      sessionId: sid,
      message: "I'm Sara, studied at LUMS, currently at Careem",
    });
    expect(res.stage).toBe("awaiting_ask");
    expect(res.replies.join(" ")).toContain("Acme");
    expect(res.replies.join(" ")).toContain("LUMS");
  });

  it("answers side questions mid-conversation without losing the current stage", () => {
    const sid = "side-q";
    processBrainMessage({ sessionId: sid, message: "Hi" });
    processBrainMessage({ sessionId: sid, message: "Sara, LUMS, Careem" });
    processBrainMessage({ sessionId: sid, message: "https://careers.acme.com/jobs/123" });

    // Ask "is this free?" while in awaiting_ask
    const freeRes = processBrainMessage({ sessionId: sid, message: "is this free?" });
    expect(freeRes.stage).toBe("awaiting_ask");
    expect(freeRes.replies[0]).toContain("100% free");

    // Ask privacy question while still in awaiting_ask
    const privRes = processBrainMessage({ sessionId: sid, message: "is my CV private?" });
    expect(privRes.stage).toBe("awaiting_ask");
    expect(privRes.replies[0]).toContain("completely private");

    // Ask which companies while still in awaiting_ask
    const coRes = processBrainMessage({ sessionId: sid, message: "which companies do you have?" });
    expect(coRes.stage).toBe("awaiting_ask");
    expect(coRes.replies[0]).toContain("Acme");

    // Still able to say "go ahead" and send the referral!
    const askRes = processBrainMessage({ sessionId: sid, message: "go ahead" });
    expect(askRes.stage).toBe("sent");

    // Natural referrer reply
    const yesRes = processBrainMessage({
      sessionId: sid,
      message: "Yes, happy to refer them!",
      role: "referrer",
    });
    expect(yesRes.stage).toBe("referred");
  });

  it("handles recent graduate / student during multi-message onboarding", () => {
    const sid = "student-flow";
    processBrainMessage({ sessionId: sid, message: "hello" });
    processBrainMessage({ sessionId: sid, message: "Zain" });
    processBrainMessage({ sessionId: sid, message: "LUMS" });
    const res = processBrainMessage({ sessionId: sid, message: "student" });
    expect(res.stage).toBe("awaiting_job");
    expect(res.replies[0]).toContain("Thanks, Zain");
  });
});
