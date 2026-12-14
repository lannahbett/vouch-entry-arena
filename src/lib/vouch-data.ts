/**
 * Front-end content and sample data for the Vouch website.
 * Everything marked `sample` is demo data for v0.1 and is labelled as such in the UI.
 * The real data comes from Kainat's backend endpoints (see API below).
 */

export const SITE = {
  /** Linq number the Text START button opens (E.164). */
  linqNumber: "+14152943539",
  /** Human-readable form of linqNumber. */
  linqNumberDisplay: "+1 (415) 294-3539",
  linqNumberIsPlaceholder: false,
  startMessage: "START",
};

export function smsStartHref(): string {
  return `sms:${SITE.linqNumber}?&body=${encodeURIComponent(SITE.startMessage)}`;
}

/** Backend endpoints owned by the logic side of the team. */
export const API = {
  health: "/api/health",
  turns: "/api/turns",
  brain: "/api/brain",
};

export type ConnectorCompany = {
  name: string;
  industry: string;
  city: string;
  verifiedReferrers: number;
  sharedSchools: string[];
};

export const SAMPLE_COMPANIES: ConnectorCompany[] = [
  { name: "Acme", industry: "Product & design", city: "Remote · EU", verifiedReferrers: 3, sharedSchools: ["LUMS", "IBA Karachi"] },
  { name: "Northwind Labs", industry: "Software", city: "Budapest", verifiedReferrers: 2, sharedSchools: ["BME", "ELTE"] },
  { name: "Bluepeak Health", industry: "Healthtech", city: "Berlin", verifiedReferrers: 1, sharedSchools: ["TU Berlin"] },
  { name: "Harbor Finance", industry: "Fintech", city: "London", verifiedReferrers: 2, sharedSchools: ["LSE", "LUMS"] },
  { name: "Lumen Retail", industry: "E-commerce", city: "Amsterdam", verifiedReferrers: 1, sharedSchools: ["UvA"] },
  { name: "Orbit Mobility", industry: "Mobility", city: "Dubai", verifiedReferrers: 2, sharedSchools: ["NUST", "LUMS"] },
];

export type ChangelogEntry = {
  version: string;
  date: string;
  title: string;
  fromFeedback?: boolean;
  items: string[];
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "v0.2.1",
    date: "December 14, 2026",
    title: "From feedback",
    fromFeedback: true,
    items: [
      "Made Try in your browser a clear secondary button beside Text START on the first screen, based on Merry Shipmas builder feedback from duc-115.",
      "Kept Text START as the primary action for the Linq challenge, with a clearly labelled browser simulation for visitors without an iPhone.",
    ],
  },
  {
    version: "v0.2",
    date: "December 14, 2026",
    title: "Real Texts",
    items: [
      "Real Linq number +1 (415) 294-3539 is live.",
      "Scan-to-text QR code for desktop visitors.",
      "3-step \"Get started\" guide on the home page.",
      "Trust & safety promises on the home and referrer pages.",
      "Clearer referrer page: request limits and verification note.",
    ],
  },
  {
    version: "v0.1",
    date: "December 13, 2026",
    title: "It Talks",
    items: [
      "Public Vouch website with the Text START button.",
      "Connector companies page (sample data, clearly labelled).",
      "Web chat simulator that walks through a full referral conversation.",
      "Redacted conversation mirror showing the five latest turns.",
      "Referrer sign-up and optional seeker profile pages (preview).",
      "This public changelog.",
    ],
  },
];

export type Turn = { from: "seeker" | "vouch" | "referrer"; text: string; at?: string };

export const SAMPLE_TURNS: Turn[] = [
  { from: "seeker", text: "START" },
  { from: "vouch", text: "Hi! 👋 I'm Vouch. What's your name, the last place you studied, and your most recent employer?" },
  { from: "seeker", text: "S***, LUMS, Careem" },
  { from: "vouch", text: "Thanks! Now send me a job link." },
  { from: "seeker", text: "https://careers.acme.com/jobs/•••" },
];

/* ---------- Sample conversation engine (simulation only) ---------- */

export type SimStage = "idle" | "onboarding" | "awaiting_job" | "awaiting_ask" | "sent";
export type SimState = { stage: SimStage; name?: string };

export function simulateReply(state: SimState, input: string): { state: SimState; replies: string[] } {
  const text = input.trim();
  const cmd = text.toUpperCase();

  if (cmd === "REPORT") {
    return { state, replies: ["Thanks for telling us. A person on the Vouch team will review this. Referrals on Vouch are always free — never pay anyone for one."] };
  }
  if (cmd === "START") {
    return {
      state: { stage: "onboarding" },
      replies: ["Hi! 👋 I'm Vouch. I help you find someone who can refer you. First, what's your name, the last place you studied, and your most recent employer?"],
    };
  }

  switch (state.stage) {
    case "idle":
      return { state, replies: ["Text START to begin. 🙂"] };
    case "onboarding": {
      const parts = text.split(",").map((p) => p.trim()).filter(Boolean);
      if (parts.length < 3) {
        return { state, replies: ["Please send all three, separated by commas — for example: Sara, LUMS, Careem"] };
      }
      const name = parts[0] ?? "there";
      return {
        state: { stage: "awaiting_job", name },
        replies: [`Thanks, ${name}! Now send me a job link. Tip: jobs at our connector companies have the best chance of a match.`],
      };
    }
    case "awaiting_job": {
      if (!/^https?:\/\/\S+$/i.test(text)) {
        return { state, replies: ["That doesn't look like a job link. Please send a link that starts with https://"] };
      }
      return {
        state: { ...state, stage: "awaiting_ask" },
        replies: [
          "Product Designer at Acme.\n\nYour estimated fit: 82%\n\nStrong matches:\n• Figma\n• UX research\n\nAreas to improve:\n• B2B product experience",
          "Good news! We found a verified Acme employee who also studied at LUMS.\n\nReply ASK to request a referral or TIPS to improve your fit first.",
        ],
      };
    }
    case "awaiting_ask": {
      if (cmd === "ASK") {
        return {
          state: { ...state, stage: "sent" },
          replies: ["Done! ✅ Your referral request has been sent.\n\nYour contact details and CV remain private until the employee agrees.\n\nI'll notify you when they respond."],
        };
      }
      if (cmd === "TIPS") {
        return { state, replies: ["Tip: add one B2B project to your CV — even a case study — and mention the outcome in numbers. Reply ASK when you're ready."] };
      }
      return { state, replies: ["Reply ASK to request a referral or TIPS to improve your fit first."] };
    }
    case "sent":
      return { state, replies: ["Your request is with your Acme connection. I'll text you as soon as they reply."] };
  }
}
