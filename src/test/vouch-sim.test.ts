import { describe, expect, it } from "vitest";
import { simulateReply } from "@/lib/vouch-data";

describe("simulator", () => {
  it("walks START → onboarding → job → ASK", () => {
    let r = simulateReply({ stage: "idle" }, "START");
    expect(r.state.stage).toBe("onboarding");
    r = simulateReply(r.state, "Sara, LUMS, Careem");
    expect(r.state).toMatchObject({ stage: "awaiting_job", name: "Sara" });
    r = simulateReply(r.state, "not a link");
    expect(r.state.stage).toBe("awaiting_job");
    r = simulateReply(r.state, "https://careers.acme.com/jobs/123");
    expect(r.state.stage).toBe("awaiting_ask");
    r = simulateReply(r.state, "ask");
    expect(r.state.stage).toBe("sent");
  });
});

import { isWorkEmail } from "@/lib/vouch-data";
describe("isWorkEmail", () => {
  it("accepts company emails and rejects personal ones", () => {
    expect(isWorkEmail("ana@acme.com")).toBe(true);
    expect(isWorkEmail("ana@gmail.com")).toBe(false);
    expect(isWorkEmail("not-an-email")).toBe(false);
  });
});
