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
  status: "active" | "recruiting";
};

export const SAMPLE_COMPANIES: ConnectorCompany[] = [
  { name: "Acme", industry: "Product & design", city: "Remote · EU", verifiedReferrers: 3, sharedSchools: ["LUMS", "IBA Karachi"], status: "active" },
  { name: "Northwind Labs", industry: "Software", city: "Budapest", verifiedReferrers: 2, sharedSchools: ["BME", "ELTE"], status: "active" },
  { name: "Bluepeak Health", industry: "Healthtech", city: "Berlin", verifiedReferrers: 1, sharedSchools: ["TU Berlin"], status: "recruiting" },
  { name: "Harbor Finance", industry: "Fintech", city: "London", verifiedReferrers: 2, sharedSchools: ["LSE", "LUMS"], status: "active" },
  { name: "Lumen Retail", industry: "E-commerce", city: "Amsterdam", verifiedReferrers: 1, sharedSchools: ["UvA"], status: "recruiting" },
  { name: "Orbit Mobility", industry: "Mobility", city: "Dubai", verifiedReferrers: 2, sharedSchools: ["NUST", "LUMS"], status: "active" },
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
    version: "v0.3",
    date: "December 15, 2026",
    title: "Both Sides",
    items: [
      "Insider preview: see the exact text a referrer receives and try YES, FLAG or NO.",
      "Why referrals matter: problem stats and the free referral policy on the home page.",
      "How Vouch makes money: employer section on the connector companies page.",
      "Referrer sign-up checks for a company email and lets you pick 1 or 2 requests a month.",
      "Connector companies show whether an alumni connector is active or still being recruited.",
    ],
  },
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

/* ---------- v0.3 content ---------- */

export const PROBLEM_STATS = [
  { value: "75–80%", label: "of resumes are filtered out by applicant tracking systems before a person reads them" },
  { value: "4–9×", label: "more likely to be hired when an employee refers you" },
  { value: "<5%", label: "of cold LinkedIn messages asking for a referral get a reply" },
];

export const EMPLOYER_MODEL = [
  { title: "Qualified pipeline fee", body: "Employers pay a flat fee when a Vouch-referred candidate is hired — far below 15–25% agency rates." },
  { title: "Recruiter talent pool", body: "Recruiters subscribe to pre-vetted candidates that insiders FLAG for other open roles." },
  { title: "Internal referral concierge", body: "Companies license Vouch to make their own employee referral programme effortless." },
];

/** Sample of the text an insider receives (simulation, no real person). */
export const SAMPLE_REFERRER_TEXT =
  "Vouch match 🤝\nA candidate who also studied at LUMS (ex-Careem) wants a referral for Product Designer at Acme.\n\nFit: 82% — Figma, UX research\nGap: B2B product experience\n\nTheir name, contact and CV stay private until you reply YES.\n\nReply YES to refer, FLAG to pass to your recruiter, NO to decline.";

export const REFERRER_REPLIES: Record<"YES" | "FLAG" | "NO", { referrer: string; seeker: string }> = {
  YES: {
    referrer: "Thank you! Here are Sara's details and CV. Please submit through your company's official referral portal.",
    seeker: "Great news! 🎉 Your Acme connection agreed to refer you. They'll submit you through Acme's referral portal.",
  },
  FLAG: {
    referrer: "Got it. A private summary goes to your recruiter. You won't be asked again about this candidate.",
    seeker: "Your Acme connection passed your profile to their recruiting team. We'll text you if they reach out.",
  },
  NO: {
    referrer: "No problem — thanks for replying. We won't share anything about you.",
    seeker: "This connection can't refer you right now. We'll keep looking for another match. 💪",
  },
};

const FREE_EMAIL = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "proton.me", "protonmail.com", "aol.com", "live.com"];

/** True when the email looks like a company address, not a personal one. */
export function isWorkEmail(email: string): boolean {
  const m = /^[^\s@]+@([^\s@]+\.[^\s@]+)$/.exec(email.trim().toLowerCase());
  return !!m && !FREE_EMAIL.includes(m[1] ?? "");
}
