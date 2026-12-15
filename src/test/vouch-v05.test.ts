import { describe, expect, it } from "vitest";
import { isFoundingConnector, simulateReply } from "@/lib/vouch-data";

describe("v0.5 sample coaching rules", () => {
  it("keeps the referral state when requesting sample TIPS", () => {
    const state = { stage: "awaiting_ask" as const, name: "Sara" };
    const result = simulateReply(state, "tips");
    expect(result.state).toEqual(state);
    expect(result.replies.join("\n")).toContain("Sample TIPS");
    expect(result.replies.join("\n")).toContain("Referrals stay free");
    expect(simulateReply(result.state, "ASK").state.stage).toBe("sent");
  });

  it("limits founding recognition to the first real sign-ups, including BT's alias", () => {
    expect(isFoundingConnector("Eaton")).toBe(true);
    expect(isFoundingConnector(" BT ")).toBe(true);
    expect(isFoundingConnector("British Telecommunications")).toBe(true);
    expect(isFoundingConnector("Acme")).toBe(false);
    expect(isFoundingConnector("Eaton Partners")).toBe(false);
  });
});