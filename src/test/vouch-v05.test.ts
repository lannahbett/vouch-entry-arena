import { describe, expect, it } from "vitest";
import { findRealCompany, simulateReply } from "@/lib/vouch-data";

describe("v0.5 sample coaching rules", () => {
  it("keeps the referral state when requesting sample TIPS", () => {
    const state = { stage: "awaiting_ask" as const, name: "Sara" };
    const result = simulateReply(state, "tips");
    expect(result.state).toEqual(state);
    expect(result.replies.join("\n")).toContain("Sample TIPS");
    expect(result.replies.join("\n")).toContain("Referrals stay free");
    expect(simulateReply(result.state, "ASK").state.stage).toBe("sent");
  });

  it("recognises real companies by name or alias, so BT is never listed twice", () => {
    expect(findRealCompany("Eaton")?.name).toBe("Eaton");
    expect(findRealCompany(" BT ")?.name).toBe("BT");
    expect(findRealCompany("British Telecommunications")?.name).toBe("BT");
    expect(findRealCompany("Acme")).toBeUndefined();
    expect(findRealCompany("Eaton Partners")).toBeUndefined();
  });
});