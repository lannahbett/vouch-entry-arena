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
  referrers: "/api/referrers",
  verifyReferrer: "/api/referrers/verify",
  approveReferrer: "/api/referrers/approve",
  companies: "/api/companies",
  metrics: "/api/metrics",
  feedback: "/api/feedback",
  profile: "/api/profile",
  badges: "/api/badges",
  stripeWebhook: "/api/webhooks/stripe",
  visit: "/api/visit",
  fitCards: "/api/fit-cards",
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
  {
    name: "Acme",
    industry: "Product & design",
    city: "Remote · EU",
    verifiedReferrers: 3,
    sharedSchools: ["LUMS", "IBA Karachi"],
    status: "active",
  },
  {
    name: "Northwind Labs",
    industry: "Software",
    city: "Budapest",
    verifiedReferrers: 2,
    sharedSchools: ["BME", "ELTE"],
    status: "active",
  },
  {
    name: "Bluepeak Health",
    industry: "Healthtech",
    city: "Berlin",
    verifiedReferrers: 1,
    sharedSchools: ["TU Berlin"],
    status: "recruiting",
  },
  {
    name: "Harbor Finance",
    industry: "Fintech",
    city: "London",
    verifiedReferrers: 2,
    sharedSchools: ["LSE", "LUMS"],
    status: "active",
  },
  {
    name: "Lumen Retail",
    industry: "E-commerce",
    city: "Amsterdam",
    verifiedReferrers: 1,
    sharedSchools: ["UvA"],
    status: "recruiting",
  },
  {
    name: "Orbit Mobility",
    industry: "Mobility",
    city: "Dubai",
    verifiedReferrers: 2,
    sharedSchools: ["NUST", "LUMS"],
    status: "active",
  },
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
    version: "v0.7.2",
    date: "December 20, 2026",
    title:
      "Feedback-Driven Simulator Fixes: Instant Sample Link, No-Reply / No-Match Answers & Clean /try Landing",
    fromFeedback: true,
    items: [
      "Fixed the built-in simulator demo URL (https://careers.acme.com/jobs/123) resolving cleanly without failing on live network fetch, and made tapping ASK/TIPS before sending a job link return a clear prompt instead of 'That doesn't look like a job link.'",
      "Added reassuring conversational answers for 'What happens if no insider replies?' (48h automatic follow-up, next-insider check, and Shareable Fit Card) and 'What if there is no match for my company?' (AI Fit Report, waiting queue alert, and /companies) in EN, PT-BR, and ES — even while an ASK request is active.",
      "Improved /try navigation: now scrolls cleanly to top and opens directly into the Browser Simulator view instead of repeating the homepage 'Which one are you?' banner.",
    ],
  },
  {
    version: "v0.7.1",
    date: "December 19, 2026",
    title: "Welcome Tour Modal & Complete EN / PT-BR / ES Website + Text Bot Localization",
    fromFeedback: true,
    items: [
      "Added an interactive Welcome Tour modal on first visit (and a 'Welcome tour' button in the header) with quick shortcuts to the 5-step Guided Walkthrough, Browser Simulator (/try), Why Vouch (/story), Build Changelog (/changelog), and Live Redacted Mirror (/mirror) so visitors and judges can explore every path (iPhone/SMS or browser) effortlessly.",
      "Completed Brazilian Portuguese (PT-BR) and Spanish (ES) translations across the entire Home experience — including 'Pick your path / Which one are you?' walkthrough steps, hero phone demo, problem stats, Live Activity strip, Trust Promises, Scan-to-Text, FAQ, Pricing cards, Welcome Tour, and Feedback widget.",
      "Extended PT-BR and ES support through the full iMessage/SMS and /try conversation flow — including onboarding prompts, job fit matches, ASK/PEDIR, TIPS/DICAS/CONSEJOS, YES/SIM/SÍ, FLAG, NO/NÃO, REFER/INDICAR/REFERIR, QUEUE/FILA/COLA, DEMO/TESTE/PRUEBA, side questions, and DELETE/APAGAR/BORRAR.",
    ],
  },
  {
    version: "v0.7",
    date: "December 19, 2026",
    title:
      "Insider UX Loop Fix, Waiting Candidate Queue, LinkedIn Admin Approval & Security Hardening",
    fromFeedback: true,
    items: [
      "Eliminated the confusing 'insider mode' text loop: replying FLAG/YES/NO with no pending request now explains clearly how referrals work, and verified insiders can text QUEUE to pull waiting candidates at their company or DEMO to practice a live referral card anytime.",
      "Added a secure admin approval workflow (/api/referrers/approve + /admin, protected by constant-time Bearer secret auth and IP rate limits) so pending LinkedIn referrers can be reviewed, activated onto /companies, and notified by text instead of staying stuck in pending review.",
      "Fixed STOP → START re-opt-in for verified referrers, normalized European 00-prefixed international phone numbers (e.g. 0036… → +36…), and added IP rate limiting to referrer signups, /api/brain text messages, and referral handoff/summary token lookups.",
    ],
  },
  {
    version: "v0.6.3",
    date: "December 18, 2026",
    title: "Brazilian Portuguese (PT-BR) & Spanish (ES) Support",
    fromFeedback: true,
    items: [
      "Added a clean EN / PT / ES language switcher in the header (plus direct shareable links via ?lang=pt and ?lang=es) with localStorage persistence across Home, Try it, For insiders, For talent sourcers, and Pricing.",
      "Added Brazilian Portuguese and Spanish conversation support over iMessage/SMS and /try — auto-detects greetings like Olá/Oi/Começar or Hola/Empezar and supports PT, ES, and EN language commands.",
    ],
  },
  {
    version: "v0.6.2",
    date: "December 18, 2026",
    title: "Complete Security Audit Pass, Fit Card Fix & /privacy + /terms",
    fromFeedback: true,
    items: [
      "Hardened /api/profile: GET without a valid profileToken returns only { found }, POST updates and DELETE enforce profileToken (401 without it), and all methods are IP rate-limited.",
      "Eliminated OTP leaks: /api/referrers never returns verificationCode in HTTP responses, verificationToken stores only a SHA-256 OTP hash, and LinkedIn sign-ups queue as pending_review instead of instant verified.",
      "Injected strict HTTP security headers (CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy) directly on every Worker response in src/server.ts, and added /privacy and /terms pages.",
      "Fixed Fit Card link spam on STOP/REPORT/invalid messages, redacted full seeker names on /api/turns during onboarding, excluded web simulation chats from real seekersOnboarded, fixed localStorage visitor + ?ref= tracking, fixed Personio subdomain company detection, stopped inventing roles on 404 links, accepted comma-separated skills without SKILLS:, and cleaned BT company metadata.",
    ],
  },
  {
    version: "v0.6.1",
    date: "December 17, 2026",
    title: "Security Hardening & UX Polish",
    fromFeedback: true,
    items: [
      "Hardened /api/profile privacy (IDOR defense): unauthenticated GET no longer exposes free-text CV summaries, names, or filenames; POST issues a signed 24h profile access token.",
      "Added privacy-safe Upstash IP rate limiting across PDF uploads, Fit Card actions, feedback (1,000-char cap), and 6-digit email OTP verification (5-attempt lockout).",
      "Hardened token & network security: fail-closed production signing secret, 7-day expiry on YES consent handoff links, SSRF redirect validation in job-link fetching, and strict HTTP security headers.",
      "Streamlined top navigation to 5 core paths, added HR/Talent Sourcer compliance role check + Android-inclusive SMS copy on /refer, jump-to-Fit-Report pill on /try, E.164 check on /profile, and 1-click Copy for Talent Sourcer on /card/$id.",
    ],
  },
  {
    version: "v0.6",
    date: "December 17, 2026",
    title: "Compliance-First Talent Sourcing & Shareable Fit Cards",
    fromFeedback: true,
    items: [
      "Shareable Anonymized Fit Cards (/card/<id> & /api/fit-cards): job seekers targeting a company with zero registered insiders yet now get a zero-PII Fit Card link they can share with a friend, alum, or Talent Sourcer.",
      "Guest Insider zero-risk actions: insiders reviewing a Fit Card or SMS can reply FLAG (forward anonymized summary to Talent Sourcing with zero personal endorsement) or YES (submit via their company's official referral portal and keep 100% of their internal bonus).",
      "Enterprise Compliance Guard on /api/referrers: routes internal HR, recruiters, and Talent Sourcers cleanly to the compliant Talent Sourcing Pilot (/employers) instead of bonus-restricted employee referral sign-ups.",
      "Updated SMS/iMessage flow for REFER, FLAG, and HIRE/PILOT to reflect enterprise bonus compliance and in-house Talent Sourcing teams.",
    ],
  },
  {
    version: "v0.5.5",
    date: "December 16, 2026",
    title: "Reliable Gemini PDF Reading, Personio & Paste Fix",
    fromFeedback: true,
    items: [
      "Upgraded Gemini PDF CV reading & Smarter Fit to active Gemini Flash models (gemini-3.5-flash-lite with automatic fallback to gemini-3.8-flash / gemini-3.6-flash) using inline application/pdf data and server error logging.",
      "Added a strict garbled-PDF safeguard: Vouch never parses compressed PDF metadata (such as ReportLab, Canva, or Word internal streams) as CV content — if AI reading is unavailable on a compressed PDF, Vouch cleanly asks you to paste your CV text or key skills instead.",
      "Fixed the job-paste flow (awaiting_paste) and added direct support for Personio and common ATS boards (BambooHR, Recruitee, SmartRecruiters, Teamtailor): pasting a role, company, and description after any unsupported or blocked link now runs the fit check immediately.",
      "Removed the paid PRO $5 upsell from fit reports while payments are paused — all Smarter Fit CV reviews, TIPS, and referrals stay free.",
    ],
  },
  {
    version: "v0.5.4",
    date: "December 16, 2026",
    title: "Real PDF CV Review (iMessage & Web)",
    fromFeedback: true,
    items: [
      "Job seekers can now attach a PDF CV directly in iMessage (Linq) OR upload their PDF right inside /try and /profile to get a real personalized AI fit review — raw PDFs are discarded right after reading for privacy.",
      "Native Gemini 2.5 Flash PDF reading extracts real skills, extra schools/employers (expanding referral matches), 3 CV strengths, 2 gaps, and 1 Before→After bullet rewrite.",
      "Live personalized FitReport card on /try replaces the static sample as soon as you upload your CV or run TIPS, with clearer step-by-step matching explanations.",
    ],
  },
  {
    version: "v0.5.3",
    date: "December 16, 2026",
    title: "LinkedIn Job Links & Tester Sources",
    fromFeedback: true,
    items: [
      "Full LinkedIn Jobs URL support: parses /jobs/view/<role>-at-<company>-<id>, numeric /jobs/view/<id>, and ?currentJobId=<id> links with automatic public page metadata lookup and clean login-wall fallback.",
      "Improved career-page job title extraction (e.g. Computacenter and ATS slugs now read the real job title instead of a generic label).",
      "Added optional ?ref= / ?utm_source= tester source tracking on /api/visit and /api/metrics so we can tell LinkedIn, HR network, and community testers apart.",
    ],
  },
  {
    version: "v0.5.2",
    date: "December 15, 2026",
    title: "Live Traction & Website Feedback",
    fromFeedback: true,
    items: [
      "Privacy-safe visitor & country tracking (POST /api/visit): deduplicates unique sessions in Upstash, filters bots/crawlers, and aggregates countries via Cloudflare's cf-ipcountry header with zero personal data.",
      "New Live on Vouch activity strip on the home page and Live Mirror showing real-time unique visitors, countries reached, verified insiders, seekers onboarded, and referral requests.",
      "New floating Share feedback widget across the site (wired to POST /api/feedback) with role selector and optional 1–5 rating.",
    ],
  },
  {
    version: "v0.5.1",
    date: "December 15, 2026",
    title: "Persistent Sessions & Live Mirror",
    fromFeedback: true,
    items: [
      "Persisted every conversation session in Upstash under its own key so Vouch never forgets your name, school, employer, job link, or skills across Cloudflare Worker isolates (web and iMessage).",
      "Persisted the latest 20 PII-redacted conversation turns in Upstash so /api/turns and the Live Mirror reflect real conversations across every Worker isolate.",
      "Added /u.js web visitor tracking for the Merry Shipmas Linq challenge and forwarded phone numbers on /api/brain.",
    ],
  },
  {
    version: "v0.5",
    date: "December 15, 2026",
    title: "Smarter Fit",
    items: [
      "Smarter Fit engine: structured 3 strengths, 2 improvement areas, and 1 Before→After CV suggestion via TIPS (powered by Gemini 2.5 Flash when configured, with honest skills-based scoring when offline).",
      "Real seeker skills & CV profile: text SKILLS: ... or save your skills, extra schools/employers, and CV summary on /profile — extra schools/employers expand matching and DELETE erases everything.",
      "PRO text command & Stripe webhook (/api/webhooks/stripe): unlocks 5 Pro Fit Pack coaching credits per seeker and records $49 Founding Partner Pilots automatically. Referrals always stay free.",
      "Privacy-safe Connector Badges & Leaderboard (/api/badges): Founding Connector, First Vouch, Door Opener, Recruiter Ally, and Fast Responder with zero PII exposed.",
      "Three clear role paths on the home page, Try it, and /employers, plus a cleaner single Companies directory.",
    ],
  },
  {
    version: "v0.4.1",
    date: "December 15, 2026",
    title: "Zero-Retention Privacy & LinkedIn",
    fromFeedback: true,
    items: [
      "Zero-retention work email verification: work emails are used once to send the 6-digit code and never stored — only a one-way SHA-256 hash and company domain are kept.",
      "New LinkedIn sign-up option on /refer so employees who prefer not to use their work email can still join as LinkedIn-verified insiders.",
      "Texting DELETE now permanently erases both seeker profiles and referrer registrations, and STOP pauses referrer notifications immediately.",
      "Improved natural job-request parsing and clearer messaging when a company has no insider matching your school or past employer yet.",
    ],
  },
  {
    version: "v0.4",
    date: "December 15, 2026",
    title: "From Feedback",
    fromFeedback: true,
    items: [
      "Vouch recognises who is texting: verified insider, job seeker, or hiring employer — no more forcing verified referrers through seeker onboarding.",
      "One number for every role: text SEEK to look for a job, REFER to help others, HIRE to join the $49 pilot, or switch anytime without losing your saved profile.",
      "Users can text FEEDBACK anytime (or submit via /api/feedback) to share product experience notes.",
      "The browser simulator includes one-tap SEEK, REFER, HIRE, and FEEDBACK role commands.",
      "New FAQ page, plus a plain note on the referrer sign-up explaining exactly how a work email is used.",
      "Eaton and BT appear on the Companies page as our first real referrers, and Try it and Become a referrer now come first in the menu.",
    ],
  },
  {
    version: "v0.3.2",
    date: "December 15, 2026",
    title: "Natural Texting",
    items: [
      "Natural free-text iMessage onboarding: start with Hi, a full intro sentence, or a job link — no rigid comma format required.",
      "Multi-message onboarding remembers partial details (including recent graduates and students) and automatically evaluates a job link sent first.",
      "Understands natural phrases like 'go ahead', 'how do I improve my fit?', and conversational YES / FLAG / NO referrer replies.",
      "Answers mid-flow questions ('is this free?', 'is my CV private?', 'which companies?') without losing your place in the conversation.",
    ],
  },
  {
    version: "v0.3.1",
    date: "December 14, 2026",
    title: "Clearer Vouch",
    fromFeedback: true,
    items: [
      "New Pricing page: free for seekers, $5 Vouch Pro Fit Pack, $49 Founding Partner Pilot.",
      "New Why Vouch page with problem data and a before-and-after comparison.",
      "Guided tour on the home page for job seekers, insiders and employers.",
    ],
  },
  {
    version: "v0.3",
    date: "December 14, 2026",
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
      '3-step "Get started" guide on the home page.',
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
  {
    from: "vouch",
    text: "Hi! 👋 I'm Vouch. What's your name, the last place you studied, and your most recent employer?",
  },
  { from: "seeker", text: "S***, LUMS, Careem" },
  { from: "vouch", text: "Thanks! Now send me a job link." },
  { from: "seeker", text: "https://careers.acme.com/jobs/•••" },
];

/* ---------- Sample conversation engine (simulation only) ---------- */

export type SimStage = "idle" | "onboarding" | "awaiting_job" | "awaiting_ask" | "sent";
export type SimState = { stage: SimStage; name?: string };

export function simulateReply(
  state: SimState,
  input: string,
): { state: SimState; replies: string[] } {
  const text = input.trim();
  const cmd = text.toUpperCase();

  if (cmd === "REPORT") {
    return {
      state,
      replies: [
        "Thanks for telling us. A person on the Vouch team will review this. Referrals on Vouch are always free — never pay anyone for one.",
      ],
    };
  }
  if (cmd === "START") {
    return {
      state: { stage: "onboarding" },
      replies: [
        "Hi! 👋 I'm Vouch. I help you find someone who can refer you. First, what's your name, the last place you studied, and your most recent employer?",
      ],
    };
  }

  switch (state.stage) {
    case "idle":
      return { state, replies: ["Text START to begin. 🙂"] };
    case "onboarding": {
      const parts = text
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length < 3) {
        return {
          state,
          replies: ["Please send all three, separated by commas — for example: Sara, LUMS, Careem"],
        };
      }
      const name = parts[0] ?? "there";
      return {
        state: { stage: "awaiting_job", name },
        replies: [
          `Thanks, ${name}! Now send me a job link. Tip: jobs at our connector companies have the best chance of a match.`,
        ],
      };
    }
    case "awaiting_job": {
      if (!/^https?:\/\/\S+$/i.test(text)) {
        return {
          state,
          replies: [
            "That doesn't look like a job link. Please send a link that starts with https://",
          ],
        };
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
          replies: [
            "Done! ✅ Your referral request has been sent.\n\nYour contact details and CV remain private until the employee agrees.\n\nI'll notify you when they respond.",
          ],
        };
      }
      if (cmd === "TIPS") {
        return {
          state,
          replies: [sampleFitTips()],
        };
      }
      return {
        state,
        replies: ["Reply ASK to request a referral or TIPS to improve your fit first."],
      };
    }
    case "sent":
      return {
        state,
        replies: [
          "Your request is with your Acme connection. I'll text you as soon as they reply.",
        ],
      };
  }
}

/* ---------- v0.3 content ---------- */

export const PROBLEM_STATS = [
  {
    value: "75–80%",
    label: "of resumes are filtered out by applicant tracking systems before a person reads them",
  },
  { value: "4–9×", label: "more likely to be hired when an employee refers you" },
  { value: "<5%", label: "of cold LinkedIn messages asking for a referral get a reply" },
];

/** Sample of the text an insider receives (simulation, no real person). */
export const SAMPLE_REFERRER_TEXT =
  "Vouch match 🤝\nA candidate who also studied at LUMS (ex-Careem) wants a referral for Product Designer at Acme.\n\nFit: 82% — Figma, UX research\nGap: B2B product experience\n\nTheir name, contact and CV stay private until you reply YES.\n\nReply YES to refer, FLAG to pass to your recruiter, NO to decline.";

export const REFERRER_REPLIES: Record<"YES" | "FLAG" | "NO", { referrer: string; seeker: string }> =
  {
    YES: {
      referrer:
        "Thank you! Here are Sara's details and CV. Please submit through your company's official referral portal.",
      seeker:
        "Great news! 🎉 Your Acme connection agreed to refer you. They'll submit you through Acme's referral portal.",
    },
    FLAG: {
      referrer:
        "Got it. A private summary goes to your recruiter. You won't be asked again about this candidate.",
      seeker:
        "Your Acme connection passed your profile to their recruiting team. We'll text you if they reach out.",
    },
    NO: {
      referrer: "No problem — thanks for replying. We won't share anything about you.",
      seeker: "This connection can't refer you right now. We'll keep looking for another match. 💪",
    },
  };

const FREE_EMAIL = [
  "gmail.com",
  "yahoo.com",
  "hotmail.com",
  "outlook.com",
  "icloud.com",
  "proton.me",
  "protonmail.com",
  "aol.com",
  "live.com",
];

/** True when the email looks like a company address, not a personal one. */
export function isWorkEmail(email: string): boolean {
  const m = /^[^\s@]+@([^\s@]+\.[^\s@]+)$/.exec(email.trim().toLowerCase());
  return !!m && !FREE_EMAIL.includes(m[1] ?? "");
}

/* ---------- v0.4 content: pricing, story, walkthrough ---------- */

export type PriceTier = {
  name: string;
  price: string;
  cadence: string;
  buyer: string;
  features: string[];
  note: string;
  highlight?: boolean;
};

export const PRICING: PriceTier[] = [
  {
    name: "Free",
    price: "$0",
    cadence: "always",
    buyer: "Job seekers",
    features: [
      "Text START — no app, no account",
      "Basic AI fit check for any job link",
      "Matching with verified alumni and former colleagues",
      "Unlimited referral requests",
    ],
    note: "Seekers never pay for an introduction.",
  },
  {
    name: "Vouch Pro Fit Pack",
    price: "$5",
    cadence: "one-time",
    buyer: "Job seekers who want deeper prep",
    features: [
      "Full AI fit report for 5 jobs",
      "Tailored CV bullet suggestions",
      "Deeper TIPS before you ask for a referral",
    ],
    note: "AI coaching only. Buying Pro never changes your matches or whether an insider says YES.",
  },
  {
    name: "Founding Partner Pilot",
    price: "$49",
    cadence: "one-time pilot, until Mar 31, 2027",
    buyer: "Startups, recruiters and HR teams",
    features: [
      "Your employees join as verified referrers under your company badge",
      '"Founding partner" listing in the companies directory',
      "Pre-screened candidates your own people vouch for",
      "Weekly partner report: referrers, requests, YES / FLAG / NO",
    ],
    note: "Less than one agency fee. This is how Vouch makes money.",
    highlight: true,
  },
];

export const STORY_STATS = [
  { value: "250+", label: "applications for a typical corporate job posting" },
  {
    value: "75–80%",
    label: "of resumes filtered out by applicant tracking systems before a person reads them",
  },
  { value: "<5%", label: "of cold LinkedIn messages asking for a referral get a reply" },
  {
    value: "30–40%",
    label: "of hires come from referrals, though referrals are only about 7% of applicants",
  },
];

export const BEFORE_AFTER = {
  before: [
    "Search LinkedIn for anyone at the company",
    "Send 40 cold messages to strangers",
    '35 ignored, 5 "sorry, I don\'t know you"',
    "Apply anyway — resume lost in the ATS",
    "Ghosted",
  ],
  after: [
    "Text Vouch the job link",
    "AI checks your fit and finds someone from your school or past employer",
    "They get one short text: YES, FLAG or NO",
    "Your details stay private until they say YES",
    "A warm referral through the company's own portal",
  ],
};

export type WalkthroughTrack = {
  id: "seeker" | "insider" | "employer";
  label: string;
  /** One line: what this visitor gets from Vouch. */
  summary: string;
  steps: { title: string; body: string }[];
  cta: { label: string; to: "/try" | "/refer" | "/employers" };
};

export const WALKTHROUGH: WalkthroughTrack[] = [
  {
    id: "seeker",
    label: "I'm looking for a job",
    summary: "Get referred by a verified employee who shares your school or past employer. Free.",
    steps: [
      {
        title: "Text START",
        body: `Send START to ${SITE.linqNumberDisplay} on iMessage or SMS. No iPhone? Use the browser simulation.`,
      },
      {
        title: "Tell us about you",
        body: "Reply with your name, last school and most recent employer — one text.",
      },
      {
        title: "Send a job link",
        body: "Vouch reads the role, shows your fit, and finds an insider you have something in common with.",
      },
      {
        title: "Reply ASK",
        body: "The insider gets a private request. You hear back by text when they answer.",
      },
    ],
    cta: { label: "Try it in your browser", to: "/try" },
  },
  {
    id: "insider",
    label: "I work at a company",
    summary: "Help people from your school or past employer get in, with one short reply.",
    steps: [
      {
        title: "Sign up with your work email or LinkedIn",
        body: "We check where you work so seekers know you're real.",
      },
      {
        title: "Get at most 1–2 texts a month",
        body: "Each one is a short summary of a candidate who shares your school or past employer.",
      },
      {
        title: "Reply YES, FLAG or NO",
        body: "YES shares their CV with you, FLAG passes them to your recruiter, NO politely declines.",
      },
    ],
    cta: { label: "Become a referrer", to: "/refer" },
  },
  {
    id: "employer",
    label: "I'm hiring",
    summary: "Receive candidates your own employees already vouch for.",
    steps: [
      {
        title: "Join the $49 pilot",
        body: "Become a founding partner and get a verified company badge.",
      },
      {
        title: "Your team vouches",
        body: "Your employees review candidates they share a background with.",
      },
      {
        title: "Get warm candidates",
        body: "Pre-screened people your own team vouched for, plus a weekly report.",
      },
    ],
    cta: { label: "See how it works for employers", to: "/employers" },
  },
];

export function smsPilotHref(): string {
  return `sms:${SITE.linqNumber}?&body=${encodeURIComponent("PILOT")}`;
}

/**
 * Companies where a real person has signed up as a referrer (not sample data).
 * Shown first on /companies and the home page with a "verified referrer" tag.
 */
/** `aliases` are other spellings the live list may use for the same company. */
export type RealCompany = { name: string; industry: string; city?: string; aliases?: string[] };

export const REAL_COMPANIES: RealCompany[] = [
  { name: "Eaton", industry: "Power management", city: "Global · EU / US" },
  {
    name: "BT",
    industry: "Telecommunications",
    city: "United Kingdom · Global",
    aliases: ["British Telecommunications"],
  },
];

export type FaqItem = { q: string; a: string };
export type FaqGroup = {
  id: "basics" | "referrers" | "seekers" | "pricing";
  title: string;
  items: FaqItem[];
};

export const FAQ: FaqGroup[] = [
  {
    id: "basics",
    title: "The basics",
    items: [
      {
        q: "What is Vouch?",
        a: "Vouch gets you a referral by text. You send a job link, and Vouch looks for a verified employee at that company who shares your school or a past employer. They reply YES, FLAG or NO.",
      },
      {
        q: "Do I need to download an app or create an account?",
        a: `No. Everything happens in your normal text messages. Text START to ${SITE.linqNumberDisplay} to begin.`,
      },
      {
        q: "I don't have an iPhone or a US number. Can I still try it?",
        a: "Yes. Open Get a referral in the menu to walk through the same conversation in your browser. It is a simulation, so nothing is sent to real people.",
      },
      {
        q: "How do I stop texts or delete my data?",
        a: "Text STOP to pause texts, or DELETE to permanently erase your profile, referrer registration and conversations.",
      },
    ],
  },
  {
    id: "referrers",
    title: "For employees who refer",
    items: [
      {
        q: "Why do you ask for my work email — and can I sign up without it?",
        a: "Work email confirms your company domain with one 6-digit code, then is permanently deleted — we never store your work email or email your work inbox again. Prefer not to use your work email? Switch to LinkedIn on the Become a referrer page.",
      },
      {
        q: "Will my employer or IT team be contacted?",
        a: "No. Vouch never contacts your employer, your manager or your IT team. If you say YES, you submit the referral yourself through your company's own referral portal.",
      },
      {
        q: "What do candidates see about me?",
        a: "Only that a verified employee at your company can refer them. They never see your work email or LinkedIn profile.",
      },
      {
        q: "How many requests will I get?",
        a: "At most 1 or 2 a month. You choose the limit when you sign up, and each request takes one reply: YES, FLAG or NO.",
      },
      {
        q: "Do I keep my company's referral bonus?",
        a: "That is between you and your employer. Vouch never pays for referrals and takes no share of any bonus your company offers.",
      },
    ],
  },
  {
    id: "seekers",
    title: "For job seekers",
    items: [
      {
        q: "What does the referrer see about me?",
        a: "First only a short summary: your first name, what you share with them, and how you fit the job. Your contact details and CV are shared only after they reply YES.",
      },
      {
        q: "What if nobody at that company is on Vouch yet?",
        a: "We tell you straight away. Jobs at the companies on the Companies page have the best chance of a match.",
      },
      {
        q: "Someone asked me to pay for a referral. What should I do?",
        a: "Never pay. Text REPORT to Vouch and we flag the account for review.",
      },
    ],
  },
  {
    id: "pricing",
    title: "Pricing",
    items: [
      {
        q: "Is it really free?",
        a: "Yes. Job seekers never pay for a referral and referrers are never paid by Vouch — a referral only means something if nobody paid for it. Companies pay to join, starting with the $49 Founding Partner Pilot.",
      },
      {
        q: "Does Pro help me get referred?",
        a: "No. Pro is an AI coaching report. Matching and referral decisions are the same for everyone.",
      },
    ],
  },
];

/* ---------- v0.5: illustrative coaching, never a real assessment ---------- */
export const SAMPLE_FIT_REPORT = {
  candidate: "Sara",
  role: "Product Designer at Acme",
  score: 82,
  strengths: [
    {
      title: "Design tooling",
      detail: "The sample profile includes Figma, a tool used in this example role.",
    },
    {
      title: "Research foundation",
      detail: "UX research experience supports understanding customer needs.",
    },
    {
      title: "Relevant product context",
      detail:
        "The sample Careem background offers a starting point for discussing product decisions.",
    },
  ],
  improvements: [
    {
      title: "Show B2B depth",
      detail: "Add a relevant case study showing how you designed for business users.",
    },
    {
      title: "Make outcomes concrete",
      detail:
        "Explain what changed after your design shipped, using only results you can substantiate.",
    },
  ],
  cvSuggestion: {
    before: "Worked on a redesign of the onboarding flow.",
    after:
      "Redesigned the onboarding flow in Figma, using UX research to identify friction and document the resulting design decisions.",
    action:
      "Replace a vague task with the tools, research and decisions you actually contributed. Add a measured outcome only if you have evidence.",
  },
};

export function sampleFitTips(): string {
  const report = SAMPLE_FIT_REPORT;
  return [
    `Sample TIPS — ${report.role}. Illustrative only, not an assessment of your CV.`,
    `3 strengths:\n${report.strengths.map((s) => `• ${s.title}: ${s.detail}`).join("\n")}`,
    `2 improvement areas:\n${report.improvements.map((s) => `• ${s.title}: ${s.detail}`).join("\n")}`,
    `1 CV suggestion:\n${report.cvSuggestion.after}\n${report.cvSuggestion.action}`,
    "Referrals stay free. Pro coaching never changes referral matching. Reply ASK when you're ready.",
  ].join("\n\n");
}

/** The real company a name refers to, matching its aliases too; undefined for anything else. */
export function findRealCompany(company: string): RealCompany | undefined {
  const wanted = company.trim().toLowerCase();
  return REAL_COMPANIES.find((c) =>
    [c.name, ...(c.aliases ?? [])].some((name) => name.toLowerCase() === wanted),
  );
}

/** Example of what a hiring team receives. Illustrative only, never a real person. */
export const SAMPLE_VOUCHED_CANDIDATE = {
  role: SAMPLE_FIT_REPORT.role,
  score: SAMPLE_FIT_REPORT.score,
  vouchedBy: "a verified Acme employee",
  sharedBackground: "Both studied at LUMS",
  strengths: SAMPLE_FIT_REPORT.strengths.map((s) => s.title),
  privacy: "Contact details and CV stay private. You reach out through Vouch.",
};
