/**
 * Server-side Vouch v0.1 ("It Talks") conversation engine, PII redactor,
 * deterministic connector matching, and bounded in-memory session/turn store.
 *
 * Web-standards only (no Node-only APIs) so it runs identically on
 * Cloudflare Workers (Nitro), Vite dev, and Vitest.
 */

import { createShareableFitCard, resetFitCardsForTests } from "./fit-cards";
import {
  analyzeFitDeterministically,
  formatFitReportForText,
  generateSmartFitReport,
  type StructuredFitReport,
} from "./fit-engine";
import {
  detectReferrerDecisionIntent,
  detectRoleIntent,
  detectSeekerActionIntent,
  detectSideQuestion,
  extractFirstUrl,
  extractOnboardingFields,
  isGreetingOrStart,
  isProCommand,
  parseFeedbackCommand,
  parseSkillsCommand,
  type PartialProfile,
  type RoleIntent,
  type SideQuestionKind,
} from "./freetext-parser";
import {
  deriveCompanyFromAtsHost,
  extractTitleFromUrlPath,
  parseLinkedInJobUrl,
} from "./job-resolver";
import { readPersistentJson, writePersistentJson } from "./persistent-store";
import { resetRateLimitForTests } from "./rate-limit";
import { SAMPLE_COMPANIES, SAMPLE_TURNS, type Turn } from "./vouch-data";
import {
  consumeProFitCredit,
  createReferralRequest,
  deleteReferrerByPhone,
  deleteSeekerProfile,
  deleteWaitingSeekersBySessionOrPhone,
  findPendingReferralForReferrerPhone,
  findVerifiedReferrerMatch,
  findWaitingSeekersForCompany,
  getProEntitlement,
  getReferrerByPhoneAnyStatus,
  getSeekerProfile,
  getVerifiedConnectorCompanies,
  getVerifiedReferrerByPhone,
  markReferrerOptedInByPhone,
  markReferrerOptedOutByPhone,
  recordPilotLead,
  recordSeekerOnboarded,
  recordUserFeedback,
  recordWaitingSeeker,
  removeWaitingSeekerById,
  resetStoreForTests,
  resolveReferralRequest,
  upsertSeekerProfile,
  type ReferralRequestRecord,
  type ReferrerRecord,
  type SeekerStoredProfile,
} from "./vouch-store";

const PUBLIC_ORIGIN = "https://vouch-entry-arena.lovable.app";

export type BrainStage =
  | "idle"
  | "onboarding"
  | "awaiting_job"
  | "awaiting_paste"
  | "awaiting_ask"
  | "sent"
  | "referred"
  | "flagged"
  | "declined"
  | "pilot_intake";

export type SeekerProfile = {
  name: string;
  school: string;
  employer: string;
  phone?: string;
  email?: string;
};

export type JobEvaluation = {
  title: string;
  company: string;
  url?: string;
  description?: string;
  fitPercent: number;
  strengths: string[];
  gaps: string[];
  cvTip: string;
  fitReport?: StructuredFitReport;
  fitCardUrl?: string;
  matchedBy?: "school" | "employer";
  matchedValue?: string;
  referrerAlias?: string;
  realReferrer?: ReferrerRecord;
};

export type BrainLocale = "en" | "pt-BR" | "es";

export type BrainSession = {
  sessionId: string;
  stage: BrainStage;
  locale?: BrainLocale;
  activeRole?: RoleIntent;
  awaitingFeedback?: boolean;
  fitCardPending?: boolean;
  profile?: SeekerProfile;
  partialProfile?: PartialProfile;
  pendingJobText?: string;
  pendingJobUrl?: string;
  job?: JobEvaluation;
  referralStatus?: "pending" | "approved" | "flagged" | "declined";
  reported?: boolean;
  optedOut?: boolean;
  processedMessageIds: string[];
  updatedAt: number;
};

export type BrainRequest = {
  sessionId?: string;
  message: string;
  role?: "seeker" | "referrer";
  channel?: "web" | "linq";
  locale?: BrainLocale;
  messageId?: string;
  seekerChatId?: string;
  seekerPhone?: string;
  resolvedJobTitle?: string;
  resolvedJobCompany?: string;
  resolvedJobBlocked?: boolean;
  resolvedJobUnreachable?: boolean;
};

export type ReferrerDispatch = {
  requestId: string;
  toPhone: string;
  text: string;
};

export type BrainResponse = {
  ok: true;
  sessionId: string;
  stage: BrainStage;
  activeRole?: RoleIntent;
  replies: string[];
  referrerPreview?: string;
  seekerNotification?: string;
  realReferrerDispatch?: ReferrerDispatch;
  fitReport?: StructuredFitReport;
  fitCardUrl?: string;
  proCredits?: number;
  duplicate?: boolean;
  simulation: boolean;
  privacyNotice: string;
};

type SampleReferrer = {
  alias: string;
  company: string;
  domains: string[];
  schools: string[];
  pastEmployers: string[];
};

const SAMPLE_REFERRERS: SampleReferrer[] = [
  {
    alias: "Verified Acme Designer",
    company: "Acme",
    domains: ["acme.com", "careers.acme.com"],
    schools: ["LUMS", "IBA Karachi"],
    pastEmployers: ["Careem", "Daraz"],
  },
  {
    alias: "Verified Northwind Engineer",
    company: "Northwind Labs",
    domains: ["northwindlabs.com", "northwind.io"],
    schools: ["BME", "ELTE"],
    pastEmployers: ["Prezi", "Wise"],
  },
  {
    alias: "Verified Bluepeak Product Lead",
    company: "Bluepeak Health",
    domains: ["bluepeak.health", "bluepeakhealth.com"],
    schools: ["TU Berlin"],
    pastEmployers: ["N26"],
  },
  {
    alias: "Verified Harbor Analyst",
    company: "Harbor Finance",
    domains: ["harborfinance.com", "harbor.finance"],
    schools: ["LSE", "LUMS"],
    pastEmployers: ["Revolut", "Monzo"],
  },
  {
    alias: "Verified Lumen PM",
    company: "Lumen Retail",
    domains: ["lumenretail.com", "lumen.shop"],
    schools: ["UvA"],
    pastEmployers: ["Booking.com"],
  },
  {
    alias: "Verified Orbit Ops Lead",
    company: "Orbit Mobility",
    domains: ["orbitmobility.com", "orbit.ae"],
    schools: ["NUST", "LUMS"],
    pastEmployers: ["Careem", "Noon"],
  },
];

const APPROVED_JOB_BOARDS = [
  "linkedin.com",
  "boards.greenhouse.io",
  "job-boards.greenhouse.io",
  "jobs.lever.co",
  "jobs.ashbyhq.com",
  "wellfound.com",
  "workable.com",
  "myworkdayjobs.com",
  "personio.de",
  "personio.com",
  "bamboohr.com",
  "smartrecruiters.com",
  "recruitee.com",
  "teamtailor.com",
  "breezy.hr",
  "icims.com",
  "jobvite.com",
];

const MAX_SESSIONS = 500;
const MAX_TURNS = 20;
const MAX_MESSAGE_IDS = 50;

const sessions = new Map<string, BrainSession>();
const recentTurns: Turn[] = [];

/** Redacts raw emails, phone numbers, query strings, job IDs, and optional seeker names. */
export function redactText(input: string, namesToMask: string[] = []): string {
  let out = input;

  // Mask email addresses
  out = out.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted email]");

  // Mask international and local phone numbers (E.164, parenthesized, spaced, dashed)
  out = out.replace(
    /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\b\d{2,4}[\s.-])\d{3,4}[\s.-]?\d{3,5}\b|\+\d{8,15}\b/g,
    "[redacted phone]",
  );

  // Redact specific job IDs / query strings in URLs while keeping domain context
  out = out.replace(
    /(https?:\/\/[^\s/]+)(\/[^\s?]*)?(\?[^\s]*)?/gi,
    (_full, origin: string, path: string | undefined) => {
      if (!path || path === "/") return origin;
      const segments = path.split("/").filter(Boolean);
      if (segments.length <= 1) return `${origin}/${segments[0] ?? ""}`;
      return `${origin}/${segments[0]}/•••`;
    },
  );

  // Mask seeker first/full name (and individual name words so "Sara Malik" masks both "Sara" and "Malik")
  for (const rawName of namesToMask) {
    const clean = rawName.trim();
    if (clean.length < 2) continue;
    const parts = clean.split(/\s+/).filter((p) => p.length >= 2);
    const targets = parts.length > 1 ? [clean, ...parts] : [clean];
    for (const part of targets) {
      const masked = `${part[0]}***`;
      const escaped = part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(`\\b${escaped}\\b`, "gi"), masked);
    }
  }

  // Mask onboarding 3-part intros ("Sara Malik, LUMS, Careem" -> "S***, LUMS, Careem") even if name wasn't saved yet
  if (
    /^[A-Za-z][A-Za-z'-]+(?:\s+[A-Za-z][A-Za-z'-]+){0,2},\s*[^,\n]{2,50},\s*[^,\n]{2,50}$/.test(
      out.trim(),
    )
  ) {
    const trimmedOut = out.trim();
    const firstComma = trimmedOut.indexOf(",");
    const leadName = trimmedOut.slice(0, firstComma).trim();
    if (
      leadName &&
      !leadName.includes("***") &&
      !/^(skills?|react|python|java|sql|figma|start)$/i.test(leadName)
    ) {
      out = `${leadName[0]}***${trimmedOut.slice(firstComma)}`;
    }
  }

  return out;
}

function recordTurn(from: Turn["from"], text: string, namesToMask: string[] = []) {
  const safeText = redactText(text, namesToMask);
  recentTurns.push({
    from,
    text: safeText,
    at: new Date().toISOString(),
  });
  while (recentTurns.length > MAX_TURNS) {
    recentTurns.shift();
  }
}

export function getRedactedTurns(limit = 5): {
  turns: Turn[];
  source: "live" | "sample";
  redacted: true;
} {
  const safeLimit = Math.max(1, Math.min(limit, 5));
  if (recentTurns.length > 0) {
    return {
      turns: recentTurns.slice(-safeLimit).map((t) => ({
        ...t,
        text: redactText(t.text),
      })),
      source: "live",
      redacted: true,
    };
  }
  return {
    turns: SAMPLE_TURNS.slice(-safeLimit).map((t) => ({
      ...t,
      text: redactText(t.text),
    })),
    source: "sample",
    redacted: true,
  };
}

export function resetEngineStateForTests() {
  sessions.clear();
  recentTurns.length = 0;
  resetStoreForTests();
  resetFitCardsForTests();
  resetRateLimitForTests();
}

const SESSION_KEY_PREFIX = "vouch:session:v1:";
const TURNS_STORE_KEY = "vouch:turns:v1";

function sessionStorageKey(sessionId: string): string {
  return `${SESSION_KEY_PREFIX}${sessionId.trim().slice(0, 120)}`;
}

function sanitizeSessionForStorage(session: BrainSession): BrainSession {
  const clone: BrainSession = { ...session };
  if (clone.job?.realReferrer) {
    const cleanRef: ReferrerRecord = { ...clone.job.realReferrer };
    delete cleanRef.email;
    clone.job = { ...clone.job, realReferrer: cleanRef };
  }
  return clone;
}

/**
 * Loads a single conversation session from durable storage (Upstash / KV / Supabase)
 * so Cloudflare Worker isolate switches NEVER forget a seeker's profile, stage, or job.
 */
export async function hydrateBrainSession(
  sessionId: string,
  readImpl: typeof readPersistentJson = readPersistentJson,
): Promise<void> {
  const cleanId = sessionId.trim();
  if (!cleanId) return;
  const stored = await readImpl<BrainSession>(sessionStorageKey(cleanId));
  if (!stored || typeof stored !== "object" || typeof stored.stage !== "string") return;
  const local = sessions.get(cleanId);
  if (!local || (typeof stored.updatedAt === "number" && stored.updatedAt >= local.updatedAt)) {
    sessions.set(cleanId, {
      ...stored,
      sessionId: cleanId,
      processedMessageIds: Array.isArray(stored.processedMessageIds)
        ? stored.processedMessageIds.slice(-MAX_MESSAGE_IDS)
        : [],
      updatedAt: typeof stored.updatedAt === "number" ? stored.updatedAt : Date.now(),
    });
  }
}

/**
 * Persists a single conversation session back to durable storage under its own key
 * so concurrent seekers never overwrite each other's state.
 */
export async function persistBrainSession(
  sessionId: string,
  writeImpl: typeof writePersistentJson = writePersistentJson,
): Promise<boolean> {
  const cleanId = sessionId.trim();
  if (!cleanId) return false;
  const session = sessions.get(cleanId);
  if (!session) return false;
  return writeImpl(sessionStorageKey(cleanId), sanitizeSessionForStorage(session));
}

/**
 * Loads the latest PII-redacted live conversation turns from durable storage so
 * GET /api/turns shows real conversations across every Cloudflare Worker isolate.
 */
export async function hydrateRedactedTurns(
  readImpl: typeof readPersistentJson = readPersistentJson,
): Promise<void> {
  const stored = await readImpl<Turn[]>(TURNS_STORE_KEY);
  if (!Array.isArray(stored) || stored.length === 0) return;

  const merged: Turn[] = [];
  const seen = new Set<string>();
  for (const item of [...stored, ...recentTurns]) {
    if (
      !item ||
      typeof item !== "object" ||
      typeof item.text !== "string" ||
      (item.from !== "seeker" && item.from !== "vouch" && item.from !== "referrer")
    ) {
      continue;
    }
    const safeText = redactText(item.text);
    const key = `${item.from}|${item.at ?? ""}|${safeText}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({
      from: item.from,
      text: safeText,
      ...(typeof item.at === "string" ? { at: item.at } : {}),
    });
  }

  merged.sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""));
  recentTurns.length = 0;
  recentTurns.push(...merged.slice(-MAX_TURNS));
}

/**
 * Persists the bounded (max 20) already-redacted live turns to durable storage.
 */
export async function persistRedactedTurns(
  writeImpl: typeof writePersistentJson = writePersistentJson,
): Promise<boolean> {
  if (recentTurns.length === 0) return false;
  const safeTurns: Turn[] = recentTurns.slice(-MAX_TURNS).map((t) => ({
    from: t.from,
    text: redactText(t.text),
    ...(t.at ? { at: t.at } : {}),
  }));
  return writeImpl(TURNS_STORE_KEY, safeTurns);
}

function getOrCreateSession(sessionId: string): BrainSession {
  let session = sessions.get(sessionId);
  if (!session) {
    if (sessions.size >= MAX_SESSIONS) {
      const oldestKey = sessions.keys().next().value;
      if (oldestKey) sessions.delete(oldestKey);
    }
    session = {
      sessionId,
      stage: "idle",
      processedMessageIds: [],
      updatedAt: Date.now(),
    };
    sessions.set(sessionId, session);
  }
  session.updatedAt = Date.now();
  return session;
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function isSupportedJobUrl(raw: string): {
  validUrl: boolean;
  supported: boolean;
  blocked: boolean;
  isLinkedIn?: boolean;
  host?: string;
  companyName?: string;
  titleGuess?: string;
} {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return { validUrl: false, supported: false, blocked: false };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { validUrl: false, supported: false, blocked: false };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const fullLower = raw.toLowerCase();

  if (fullLower.includes("blocked") || fullLower.includes("403")) {
    return { validUrl: true, supported: true, blocked: true, host };
  }

  // Dedicated LinkedIn Jobs handling (slug, numeric /jobs/view/<id>, ?currentJobId=<id>, lnkd.in)
  const linkedIn = parseLinkedInJobUrl(parsed);
  if (linkedIn.isLinkedInJob || host === "lnkd.in") {
    return {
      validUrl: true,
      supported: true,
      blocked: false,
      isLinkedIn: true,
      host,
      companyName: linkedIn.companyGuess ?? "this company",
      ...(linkedIn.titleGuess ? { titleGuess: linkedIn.titleGuess } : {}),
    };
  }

  // Match live verified connector company domains first (skip synthetic linkedin: slugs)
  for (const liveCo of getVerifiedConnectorCompanies()) {
    if (liveCo.companyDomain.startsWith("linkedin:")) continue;
    if (host === liveCo.companyDomain || host.endsWith(`.${liveCo.companyDomain}`)) {
      return {
        validUrl: true,
        supported: true,
        blocked: false,
        host,
        companyName: liveCo.name,
        titleGuess: inferTitleFromPath(parsed.pathname, liveCo.name),
      };
    }
  }

  // Match known sample connector company domains directly
  for (const ref of SAMPLE_REFERRERS) {
    if (ref.domains.some((d) => host === d || host.endsWith(`.${d}`))) {
      return {
        validUrl: true,
        supported: true,
        blocked: false,
        host,
        companyName: ref.company,
        titleGuess: inferTitleFromPath(parsed.pathname, ref.company),
      };
    }
  }

  // Match approved job boards or standard careers.* / jobs.* company subdomains
  const onApprovedBoard = APPROVED_JOB_BOARDS.some(
    (board) => host === board || host.endsWith(`.${board}`),
  );
  const isCareersSubdomain = host.startsWith("careers.") || host.startsWith("jobs.");

  if (!onApprovedBoard && !isCareersSubdomain) {
    return { validUrl: true, supported: false, blocked: false, host };
  }

  // Check if path/host mentions one of our connector companies
  for (const company of SAMPLE_COMPANIES) {
    const slug = company.name.toLowerCase().split(" ")[0];
    if (slug && fullLower.includes(slug)) {
      return {
        validUrl: true,
        supported: true,
        blocked: false,
        host,
        companyName: company.name,
        titleGuess: inferTitleFromPath(parsed.pathname, company.name),
      };
    }
  }

  // Derive company name from ATS subdomain (Personio, BambooHR, Workday), careers.<company>.com, or board slug
  let derivedCompany = "this company";
  const atsCompany = deriveCompanyFromAtsHost(host);
  if (atsCompany) {
    derivedCompany = atsCompany;
  } else if (isCareersSubdomain) {
    const base = host.replace(/^(careers|jobs)\./, "").split(".")[0] ?? "";
    if (base) derivedCompany = capitalizeWords(base);
  } else {
    const firstSeg = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    const ignored = new Set(["job", "jobs", "view", "offer", "apply", "en", "de", "hu", "fr"]);
    if (firstSeg && !ignored.has(firstSeg.toLowerCase()) && !/^\d+$/.test(firstSeg)) {
      derivedCompany = capitalizeWords(firstSeg.replace(/[-_]+/g, " "));
    }
  }

  return {
    validUrl: true,
    supported: true,
    blocked: false,
    host,
    companyName: derivedCompany,
    titleGuess: inferTitleFromPath(parsed.pathname, derivedCompany),
  };
}

function capitalizeWords(str: string): string {
  return str
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w[0] ?? "").toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function inferTitleFromPath(pathname: string, company: string): string {
  const slugTitle = extractTitleFromUrlPath(pathname);
  if (slugTitle) return slugTitle;

  const lower = pathname.toLowerCase();
  if (lower.includes("engineer") || lower.includes("swe") || lower.includes("backend")) {
    return "Software Engineer";
  }
  if (lower.includes("data") || lower.includes("analyst")) {
    return "Data Analyst";
  }
  if (lower.includes("product-manager") || lower.includes("pm")) {
    return "Product Manager";
  }
  if (company === "Acme") return "Product Designer";
  return "Product Specialist";
}

function deriveFallbackCompanyFromUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const ats = deriveCompanyFromAtsHost(host);
    if (ats) return ats;
    if (host.startsWith("careers.") || host.startsWith("jobs.")) {
      const base = host.replace(/^(careers|jobs)\./, "").split(".")[0] ?? "";
      if (base && base.length >= 2) return capitalizeWords(base.replace(/[-_]+/g, " "));
    }
    const base = host.split(".")[0] ?? "";
    const genericHosts = new Set([
      "linkedin",
      "indeed",
      "glassdoor",
      "boards",
      "job-boards",
      "jobs",
      "careers",
      "apply",
      "personio",
    ]);
    if (base && base.length >= 2 && !genericHosts.has(base)) {
      return capitalizeWords(base.replace(/[-_]+/g, " "));
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function cleanPastedField(raw: string, maxLen: number): string {
  return raw
    .replace(/^[\s•\-*–—:]+/, "")
    .replace(/[.,;:\-–—!?]+$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function extractFromPastedDescription(
  text: string,
  options?: { lenient?: boolean; fallbackCompany?: string },
): {
  company: string;
  title: string;
} | null {
  const trimmed = text.trim();
  const minLen = options?.lenient ? 8 : 12;
  if (trimmed.length < minLen) return null;

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const firstLine = lines[0] ?? trimmed;

  // 1. Explicit labelled lines ("Role: ...", "Title: ...", "Company: ...", "Employer: ...")
  const roleLabel = trimmed.match(/^(?:role|job\s*title|title|position)\s*[:\-–—]\s*(.+)$/im);
  const companyLabel = trimmed.match(/^(?:company|employer|organization|org)\s*[:\-–—]\s*(.+)$/im);
  if (roleLabel?.[1] && companyLabel?.[1]) {
    const title = cleanPastedField(roleLabel[1], 72);
    const company = cleanPastedField(companyLabel[1], 50);
    if (title.length >= 2 && company.length >= 2) {
      return { title, company };
    }
  }

  // Strip natural conversational lead-ins on the first line ("I want a referral for a Frontend Engineer role at Stripe")
  const cleanedFirstLine = firstLine
    .replace(
      /^(?:i\s+(?:want|would\s+like|need|'d\s+like)\s+(?:a\s+referral\s+for|to\s+apply\s+(?:for|to))\s+(?:a|an|the)?\s*|(?:looking|applying)\s+for\s+(?:a|an|the)?\s*)/i,
      "",
    )
    .trim();

  // 2. "Role at Company" on any of the first 3 lines (supports pasted job descriptions with headers/lead-ins)
  for (const rawLine of lines.slice(0, 3)) {
    const lineCandidate = rawLine
      .replace(
        /^(?:i\s+(?:want|would\s+like|need|'d\s+like)\s+(?:a\s+referral\s+for|to\s+apply\s+(?:for|to))\s+(?:a|an|the)?\s*|(?:looking|applying)\s+for\s+(?:a|an|the)?\s*|we\s+are\s+(?:hiring|looking\s+for)\s+(?:a|an|the)?\s*)/i,
        "",
      )
      .trim();
    const atMatch = lineCandidate.match(
      /^([A-Za-z][A-Za-z0-9 /&+().-]{2,65}?)\s+(?:role\s+|position\s+|job\s+)?at\s+([A-Za-z0-9][A-Za-z0-9 &.'-]{1,45}?)(?:\s*(?:[-–—|,:]|$))/i,
    );
    if (atMatch?.[1] && atMatch[2]) {
      const title = cleanPastedField(atMatch[1].replace(/\s+(?:role|position|job)$/i, ""), 72);
      const company = cleanPastedField(atMatch[2], 50);
      if (title.length >= 2 && company.length >= 2) {
        return { title, company };
      }
    }
  }

  // 3. Separator format on line 1: "Role | Company", "Role — Company", "Role - Company", or "Role, Company"
  const sepMatch = cleanedFirstLine.match(
    /^([A-Za-z][A-Za-z0-9 /&+().]{2,65}?)\s*(?:\||—|–|\s-\s|,\s*)\s*([A-Za-z0-9][A-Za-z0-9 &.'-]{1,45}?)(?:\s*(?:\||—|–|\s-\s|:|$))/,
  );
  if (sepMatch?.[1] && sepMatch[2]) {
    const left = cleanPastedField(sepMatch[1], 72);
    const right = cleanPastedField(sepMatch[2], 50);
    const rightWords = right.split(/\s+/).length;
    if (left.length >= 3 && right.length >= 2 && rightWords <= 5) {
      return { title: left, company: right };
    }
  }

  // 4. Multi-line paste: Line 1 = Role, Line 2 = Company, Line 3+ = Job description
  if (lines.length >= 2) {
    const line1 = cleanPastedField(
      (lines[0] ?? "").replace(/^(?:role|job\s*title|title|position)\s*[:\-–—]\s*/i, ""),
      72,
    );
    const line2 = cleanPastedField(
      (lines[1] ?? "").replace(/^(?:company|employer|organization)\s*[:\-–—]\s*/i, ""),
      50,
    );
    if (
      line1.length >= 3 &&
      line1.length <= 72 &&
      line2.length >= 2 &&
      line2.length <= 45 &&
      line2.split(/\s+/).length <= 5 &&
      !/[.!?]/.test(line2)
    ) {
      return { title: line1, company: line2 };
    }
  }

  // 5. Check if any live verified or sample connector company name is mentioned
  const lower = trimmed.toLowerCase();
  for (const c of getVerifiedConnectorCompanies()) {
    if (lower.includes(c.name.toLowerCase())) {
      return {
        company: c.name,
        title: roleLabel?.[1]
          ? cleanPastedField(roleLabel[1], 72)
          : inferTitleFromPath(lower, c.name),
      };
    }
  }
  for (const c of SAMPLE_COMPANIES) {
    if (lower.includes(c.name.toLowerCase())) {
      return {
        company: c.name,
        title: roleLabel?.[1]
          ? cleanPastedField(roleLabel[1], 72)
          : inferTitleFromPath(lower, c.name),
      };
    }
  }

  // 6. Lenient fallback in awaiting_paste: NEVER reject a pasted job description!
  if (options?.lenient) {
    const company =
      (companyLabel?.[1] ? cleanPastedField(companyLabel[1], 50) : undefined) ??
      options.fallbackCompany ??
      "Target Company";
    const candidateTitle = roleLabel?.[1]
      ? cleanPastedField(roleLabel[1], 72)
      : firstLine.length >= 4 && firstLine.length <= 72 && !firstLine.includes(".")
        ? cleanPastedField(firstLine, 72)
        : inferTitleFromPath(lower, company);
    return {
      title: candidateTitle || "Target Role",
      company,
    };
  }

  return null;
}

function evaluateJobAndMatch(
  profile: SeekerProfile,
  companyName: string,
  title: string,
  url?: string,
  hostHint?: string,
  storedProfile?: SeekerStoredProfile,
  jobDescription?: string,
): JobEvaluation {
  const targetCompany = normalize(companyName);
  const allSchools = new Set(
    [profile.school, ...(storedProfile?.schools ?? [])].map(normalize).filter(Boolean),
  );
  const allEmployers = new Set(
    [profile.employer, ...(storedProfile?.employers ?? [])].map(normalize).filter(Boolean),
  );

  let matchedBy: "school" | "employer" | undefined;
  let matchedValue: string | undefined;
  let referrerAlias: string | undefined;
  let realReferrer: ReferrerRecord | undefined;
  let resolvedCompany = companyName;

  // 1. Prioritize real verified referrers registered in v0.3+ (including extra schools/employers from /profile)
  const liveMatch = findVerifiedReferrerMatch({
    companyName,
    ...(hostHint ? { companyDomainHint: hostHint } : {}),
    seekerSchool: profile.school,
    seekerEmployer: profile.employer,
    ...(storedProfile?.schools.length ? { extraSchools: storedProfile.schools } : {}),
    ...(storedProfile?.employers.length ? { extraEmployers: storedProfile.employers } : {}),
  });

  if (liveMatch) {
    realReferrer = liveMatch.referrer;
    matchedBy = liveMatch.matchedBy;
    matchedValue = liveMatch.matchedValue;
    referrerAlias =
      liveMatch.referrer.verificationMethod === "linkedin"
        ? `LinkedIn-verified ${liveMatch.referrer.company} employee (self-reported)`
        : `Domain-verified ${liveMatch.referrer.company} employee`;
    resolvedCompany = liveMatch.referrer.company;
  } else {
    // 2. Fallback to sample referrers for demo/simulation
    const companyReferrers = SAMPLE_REFERRERS.filter(
      (r) =>
        normalize(r.company) === targetCompany ||
        normalize(r.company).includes(targetCompany) ||
        targetCompany.includes(normalize(r.company)),
    );
    if (companyReferrers[0]) {
      resolvedCompany = companyReferrers[0].company;
    }

    for (const ref of companyReferrers) {
      const schoolHit = ref.schools.find((s) => allSchools.has(normalize(s)));
      if (schoolHit) {
        matchedBy = "school";
        matchedValue = schoolHit;
        referrerAlias = ref.alias;
        break;
      }
      const empHit = ref.pastEmployers.find((e) => allEmployers.has(normalize(e)));
      if (empHit) {
        matchedBy = "employer";
        matchedValue = empHit;
        referrerAlias = ref.alias;
        break;
      }
    }
  }

  const fitReport = analyzeFitDeterministically({
    seekerName: profile.name,
    school: profile.school,
    employer: profile.employer,
    ...(storedProfile?.schools.length ? { extraSchools: storedProfile.schools } : {}),
    ...(storedProfile?.employers.length ? { extraEmployers: storedProfile.employers } : {}),
    ...(storedProfile?.skills.length ? { skills: storedProfile.skills } : {}),
    ...(storedProfile?.cvSummary ? { cvSummary: storedProfile.cvSummary } : {}),
    jobTitle: title,
    jobCompany: resolvedCompany,
    ...(jobDescription ? { jobDescription } : {}),
  });

  const strengths = fitReport.strengths.map((s) => s.title);
  const gaps = fitReport.improvements.map((i) => i.title);
  const cvTip = fitReport.cvSuggestion.action;
  const fitPercent = fitReport.score ?? (matchedBy ? 82 : 74);

  const evaluation: JobEvaluation = {
    title,
    company: resolvedCompany,
    fitPercent,
    strengths,
    gaps,
    cvTip,
    fitReport,
  };
  if (url !== undefined) evaluation.url = url;
  if (jobDescription && jobDescription.trim().length > 0) {
    evaluation.description = jobDescription.trim().slice(0, 3000);
  }
  if (matchedBy !== undefined) evaluation.matchedBy = matchedBy;
  if (matchedValue !== undefined) evaluation.matchedValue = matchedValue;
  if (referrerAlias !== undefined) evaluation.referrerAlias = referrerAlias;
  if (realReferrer !== undefined) evaluation.realReferrer = realReferrer;

  return evaluation;
}

function buildReferrerPreview(profile: SeekerProfile, job: JobEvaluation): string {
  const connectionIntro =
    job.matchedBy === "school"
      ? `A ${job.matchedValue} graduate`
      : `A former ${job.matchedValue} colleague`;

  // Privacy boundary: NEVER include seeker phone, email, or full name before YES
  return [
    `${connectionIntro} is interested in a ${job.title} role at ${job.company}.`,
    "",
    `Estimated fit: ${job.fitPercent}%`,
    "",
    "Candidate summary:",
    `• Previous experience at ${profile.employer}`,
    `• Strong match: ${job.strengths[0]}`,
    `• Strong match: ${job.strengths[1]}`,
    "",
    "Reply:",
    `YES — Refer via ${job.company}'s official portal (keep 100% of your company's referral bonus).`,
    "FLAG — Pass anonymized fit card to your Talent Sourcing team (zero personal endorsement).",
    "NO — Decline the request.",
  ].join("\n");
}

function detectMessageLocale(text: string): {
  locale: BrainLocale;
  explicitSwitch: boolean;
  isGreeting: boolean;
} | null {
  const clean = text.trim().toLowerCase();
  if (!clean) return null;
  if (/^(pt|pt-br|portugues|português|br)$/.test(clean)) {
    return { locale: "pt-BR", explicitSwitch: true, isGreeting: true };
  }
  if (/^(es|espanol|español|spanish)$/.test(clean)) {
    return { locale: "es", explicitSwitch: true, isGreeting: true };
  }
  if (/^(en|english|ingl[eê]s)$/.test(clean)) {
    return { locale: "en", explicitSwitch: true, isGreeting: true };
  }
  if (
    /^(ol[aá]|oi|bom\s+dia|boa\s+tarde|boa\s+noite|come[çc]ar|iniciar\s+em\s+portugu[eê]s)[\s!.,?]*$/.test(
      clean,
    )
  ) {
    return { locale: "pt-BR", explicitSwitch: false, isGreeting: true };
  }
  if (
    /^(hola|buenos\s+d[ií]as|buenas\s+tardes|buenas\s+noches|empezar|comenzar)[\s!.,?]*$/.test(
      clean,
    )
  ) {
    return { locale: "es", explicitSwitch: false, isGreeting: true };
  }
  return null;
}

function localizedGreeting(locale: BrainLocale): string {
  if (locale === "pt-BR") {
    return "Olá! 👋 Sou a Vouch. Ajudo você a encontrar um colaborador que possa indicar você. Primeiro, qual é o seu nome, sua última faculdade e seu empregador mais recente? (Ex: Ana, USP, Nubank)";
  }
  if (locale === "es") {
    return "¡Hola! 👋 Soy Vouch. Te ayudo a encontrar a un empleado que pueda referirte. Primero, ¿cuál es tu nombre, tu última universidad y tu empleador más reciente? (Ej: Ana, UNAM, Mercado Libre)";
  }
  return "Hi! 👋 I'm Vouch. I help you find someone who can refer you. First, what's your name, the last place you studied, and your most recent employer?";
}

function localizedPostOnboarding(locale: BrainLocale, name: string): string {
  if (locale === "pt-BR") {
    return `Obrigado, ${name}! Agora envie o link de qualquer vaga (LinkedIn ou site da empresa) — e você pode anexar seu CV (PDF) aqui ou em /profile para uma análise real de fit. Dica: vagas em /companies já têm colaboradores verificados.`;
  }
  if (locale === "es") {
    return `¡Gracias, ${name}! Ahora envíame cualquier enlace de vacante (LinkedIn o portal de empresa) — y puedes adjuntar tu CV (PDF) aquí o en /profile para una revisión real de ajuste. Consejo: las vacantes en /companies ya tienen empleados verificados.`;
  }
  return `Thanks, ${name}! Now send me any job link (LinkedIn or company careers) — and feel free to attach your CV (PDF) here or upload it at /profile for a real AI CV review. Tip: jobs at /companies already have verified insiders.`;
}

function localizedStopReply(locale: BrainLocale): string {
  if (locale === "pt-BR") {
    return "Combinado — você não receberá mais mensagens da Vouch. Envie START quando quiser voltar.";
  }
  if (locale === "es") {
    return "Listo — no recibirás más mensajes de Vouch. Envía START cuando quieras volver.";
  }
  return "Got it — you won't receive more texts from Vouch. Text START anytime if you'd like to come back.";
}

function isSuspiciousPaymentMessage(text: string): boolean {
  return /\b(pay|fee|venmo|paypal|wire|money|cash|crypto)\b.*\b(refer|referral|vouch)\b|\b(refer|referral)\b.*\b(fee|pay|money|cost)\b/i.test(
    text,
  );
}

export function processBrainMessage(req: BrainRequest): BrainResponse {
  const sessionId =
    req.sessionId && req.sessionId.trim().length > 0
      ? req.sessionId.trim().slice(0, 80)
      : crypto.randomUUID();
  const session = getOrCreateSession(sessionId);
  const text = (req.message ?? "").trim();
  const cmd = text.toUpperCase();
  const role = req.role ?? "seeker";
  const isLinq = req.channel === "linq";

  if (req.locale) {
    session.locale = req.locale;
  }
  const detectedLocale = detectMessageLocale(text);
  if (detectedLocale) {
    session.locale = detectedLocale.locale;
  }
  const activeLocale: BrainLocale = session.locale ?? "en";
  const privacyNotice =
    "Candidate contact details and CV stay private until a verified referrer replies YES.";

  // Duplicate webhook / message protection
  if (req.messageId) {
    if (session.processedMessageIds.includes(req.messageId)) {
      return {
        ok: true,
        sessionId,
        stage: session.stage,
        replies: [],
        duplicate: true,
        simulation: !isLinq,
        privacyNotice,
      };
    }
    session.processedMessageIds.push(req.messageId);
    if (session.processedMessageIds.length > MAX_MESSAGE_IDS) {
      session.processedMessageIds.shift();
    }
  }

  // Respect STOP opt-out unless user explicitly sends START again
  if (session.optedOut && cmd !== "START" && cmd !== "DELETE") {
    return {
      ok: true,
      sessionId,
      stage: session.stage,
      replies: [],
      simulation: !isLinq,
      privacyNotice,
    };
  }

  const namesToMask: string[] = [];
  if (session.profile?.name) namesToMask.push(session.profile.name);
  if (session.partialProfile?.name) namesToMask.push(session.partialProfile.name);
  if ((session.stage === "idle" || session.stage === "onboarding") && text.length > 0) {
    const guessedIntro = extractOnboardingFields(text);
    if (guessedIntro.name) namesToMask.push(guessedIntro.name);
  }

  // Record inbound turn safely (redacted!)
  if (text.length > 0) {
    recordTurn(role, text, namesToMask);
  }

  const seekerProfileKey = req.seekerPhone ?? sessionId;

  const finish = (
    replies: string[],
    extra?: {
      referrerPreview?: string;
      seekerNotification?: string;
      realReferrerDispatch?: ReferrerDispatch;
      fitReport?: StructuredFitReport;
      proCredits?: number;
    },
  ): BrainResponse => {
    const mask = session.profile?.name ? [session.profile.name] : [];
    for (const r of replies) {
      recordTurn("vouch", r, mask);
    }
    return {
      ok: true,
      sessionId,
      stage: session.stage,
      ...(session.activeRole ? { activeRole: session.activeRole } : {}),
      replies,
      ...extra,
      simulation: !isLinq,
      privacyNotice,
    };
  };

  if (!text) {
    return finish(["Please send a message or text START to begin."]);
  }

  function buildSideQuestionAnswer(kind: SideQuestionKind, stage: BrainStage): string {
    const stageHint =
      stage === "onboarding"
        ? "Whenever you're ready, share your name, last school, and most recent employer."
        : stage === "awaiting_job" || stage === "awaiting_paste"
          ? "Send a job link (or paste the role and company) whenever you're ready."
          : stage === "awaiting_ask"
            ? "Reply ASK (or 'go ahead') to send the referral request, or TIPS for fit advice."
            : stage === "sent"
              ? "Your referral request is still active — I'll text you as soon as your connection replies."
              : "Send Hi or START (or paste a job link) whenever you'd like to begin.";

    if (kind === "free") {
      return `Yes — referrals on Vouch are always 100% free for job seekers, and we never pay referrers. Companies pay for the platform.\n\n${stageHint}`;
    }
    if (kind === "privacy") {
      return `Your name, phone number, and CV stay completely private until a verified employee replies YES.\n\n${stageHint}`;
    }
    if (kind === "companies") {
      const liveNames = getVerifiedConnectorCompanies().map((c) => c.name);
      const names = liveNames.length > 0 ? liveNames : SAMPLE_COMPANIES.map((c) => c.name);
      return `Current connector companies: ${names.join(", ")}. See the full list at ${PUBLIC_ORIGIN}/companies.\n\n${stageHint}`;
    }
    return `Text me your name, last school, and most recent employer, then send a job link. I check your fit and match you with a verified employee who shares your background.\n\n${stageHint}`;
  }

  function buildMissingOnboardingPrompt(partial: PartialProfile): string {
    if (partial.name && partial.school && !partial.employer) {
      return `Got it — ${partial.name} from ${partial.school}. What's your most recent employer? (Reply "student" if you're a recent grad.)`;
    }
    if (partial.name && !partial.school && partial.employer) {
      return `Thanks, ${partial.name} (${partial.employer}). Where did you last study?`;
    }
    if (!partial.name && partial.school && partial.employer) {
      return `Got ${partial.school} and ${partial.employer}! What's your name?`;
    }
    if (partial.name && !partial.school && !partial.employer) {
      return `Nice to meet you, ${partial.name}! Where did you last study, and what's your most recent employer?`;
    }
    if (!partial.name && partial.school && !partial.employer) {
      return `Got ${partial.school}! What's your name and most recent employer?`;
    }
    if (!partial.name && !partial.school && partial.employer) {
      return `Got ${partial.employer}! What's your name and where did you last study?`;
    }
    return "Tell me your name, the last place you studied, and your most recent employer — in one line or separate texts (for example: Sara, LUMS, Careem).";
  }

  function evaluateJobInput(
    session: BrainSession,
    profile: SeekerProfile,
    inputText: string,
    req: BrainRequest,
  ): string[] {
    const inlineUrl = extractFirstUrl(inputText);

    if (inlineUrl) {
      const urlCheck = isSupportedJobUrl(inlineUrl);
      if (!urlCheck.validUrl) {
        return [
          "That doesn't look like a valid job link. Please send an https:// link from a company career page or approved job board.",
        ];
      }
      if (!urlCheck.supported) {
        session.stage = "awaiting_paste";
        session.pendingJobUrl = inlineUrl;
        return [
          "Vouch currently reads links from verified company career pages and common job boards (Greenhouse, Lever, Ashby, Personio, Workday, LinkedIn). You can paste the job title, company, and description right here and I'll run your fit check.",
        ];
      }

      const resolvedCompany =
        req.resolvedJobCompany?.trim() ||
        (urlCheck.companyName && urlCheck.companyName !== "this company"
          ? urlCheck.companyName
          : undefined);
      const resolvedTitle = req.resolvedJobTitle?.trim() || urlCheck.titleGuess || "Product Role";

      const unreachableWithoutTitle =
        Boolean(req.resolvedJobUnreachable) && !req.resolvedJobTitle?.trim();

      if (
        urlCheck.blocked ||
        unreachableWithoutTitle ||
        (req.resolvedJobBlocked && !resolvedCompany) ||
        !resolvedCompany
      ) {
        session.stage = "awaiting_paste";
        session.pendingJobUrl = inlineUrl;
        if (urlCheck.isLinkedIn) {
          return [
            "I got your LinkedIn job link! LinkedIn hid the role and company behind a login wall, so reply with just the role and company (for example: Sales Order Management Specialist at Computacenter) and I'll match you right away.",
          ];
        }
        return [
          "I couldn't open or read the role from that job page. Please paste the job title, company, and description here, and I'll check it for you.",
        ];
      }

      delete session.pendingJobUrl;
      const storedProfile = getSeekerProfile(seekerProfileKey) ?? getSeekerProfile(sessionId);
      const evaluation = evaluateJobAndMatch(
        profile,
        resolvedCompany,
        resolvedTitle,
        inlineUrl,
        urlCheck.isLinkedIn ? undefined : urlCheck.host,
        storedProfile,
      );
      session.job = evaluation;
      session.fitCardPending = true;

      const fitSummaryLine =
        evaluation.fitReport && evaluation.fitReport.score !== null
          ? `Your fit score: ${evaluation.fitReport.score}% (based on your saved CV/skills)`
          : `Initial match check — attach your CV (PDF) here, upload at /try or /profile, or text "SKILLS: ..." for a real AI CV review & fit score.`;

      if (!evaluation.matchedBy) {
        session.stage = "awaiting_job";
        recordWaitingSeeker({
          sessionId,
          ...(req.seekerChatId ? { seekerChatId: req.seekerChatId } : {}),
          ...(req.seekerPhone ? { seekerPhone: req.seekerPhone } : {}),
          seekerName: profile.name,
          seekerSchool: profile.school,
          seekerEmployer: profile.employer,
          jobTitle: evaluation.title,
          jobCompany: evaluation.company,
          ...(evaluation.url ? { jobUrl: evaluation.url } : {}),
          fitPercent: evaluation.fitPercent,
          strengths: evaluation.strengths,
          gaps: evaluation.gaps,
        });
        return [
          `${evaluation.title} at ${evaluation.company}.\n\n${fitSummaryLine}\n\nHow matching works: Vouch connects you with verified insiders who share your school or a past employer. No verified insider at ${evaluation.company} matches your background yet — reply TIPS (or attach your PDF CV) for your personal CV review & rewrite, we'll text you if an insider joins, or browse active companies at /companies.`,
        ];
      }

      session.stage = "awaiting_ask";
      const matchReason =
        evaluation.matchedBy === "school"
          ? `also studied at ${evaluation.matchedValue}`
          : `also worked at ${evaluation.matchedValue}`;

      return [
        `${evaluation.title} at ${evaluation.company}.\n\n${fitSummaryLine}\n\nStrong matches:\n• ${evaluation.strengths[0]}\n• ${evaluation.strengths[1]}\n\nAreas to improve:\n• ${evaluation.gaps[0]}`,
        `Good news! We found a verified ${evaluation.company} employee who ${matchReason}.\n\nReply ASK (or "go ahead") to send them an anonymous referral request (your contact details stay hidden until they say YES), or attach your PDF CV / reply TIPS for a full CV review first.`,
      ];
    }

    // Paste-the-description fallback (lenient while in awaiting_paste so pasted role+company+description is always accepted)
    const fallbackCompany = deriveFallbackCompanyFromUrl(session.pendingJobUrl);
    const pasted = extractFromPastedDescription(inputText, {
      lenient: session.stage === "awaiting_paste",
      ...(fallbackCompany ? { fallbackCompany } : {}),
    });
    if (pasted) {
      const storedProfile = getSeekerProfile(seekerProfileKey) ?? getSeekerProfile(sessionId);
      const savedUrl = session.pendingJobUrl;
      delete session.pendingJobUrl;
      const evaluation = evaluateJobAndMatch(
        profile,
        pasted.company,
        pasted.title,
        savedUrl,
        undefined,
        storedProfile,
        inputText,
      );
      session.job = evaluation;
      session.fitCardPending = true;

      const fitSummaryLine =
        evaluation.fitReport && evaluation.fitReport.score !== null
          ? `Your fit score: ${evaluation.fitReport.score}% (based on your saved CV/skills)`
          : `Initial match check — attach your CV (PDF) here, upload at /try or /profile, or text "SKILLS: ..." for a real AI CV review & fit score.`;

      if (!evaluation.matchedBy) {
        session.stage = "awaiting_job";
        recordWaitingSeeker({
          sessionId,
          ...(req.seekerChatId ? { seekerChatId: req.seekerChatId } : {}),
          ...(req.seekerPhone ? { seekerPhone: req.seekerPhone } : {}),
          seekerName: profile.name,
          seekerSchool: profile.school,
          seekerEmployer: profile.employer,
          jobTitle: evaluation.title,
          jobCompany: evaluation.company,
          ...(evaluation.url ? { jobUrl: evaluation.url } : {}),
          fitPercent: evaluation.fitPercent,
          strengths: evaluation.strengths,
          gaps: evaluation.gaps,
        });
        return [
          `${evaluation.title} at ${evaluation.company}.\n\n${fitSummaryLine}\n\nHow matching works: Vouch connects you with verified insiders who share your school or a past employer. No verified insider at ${evaluation.company} matches your background yet — reply TIPS (or attach your PDF CV) for your personal CV review & rewrite, or browse active companies at /companies.`,
        ];
      }

      session.stage = "awaiting_ask";
      const matchReason =
        evaluation.matchedBy === "school"
          ? `also studied at ${evaluation.matchedValue}`
          : `also worked at ${evaluation.matchedValue}`;

      return [
        `${evaluation.title} at ${evaluation.company}.\n\n${fitSummaryLine}\n\nStrong matches:\n• ${evaluation.strengths[0]}\n• ${evaluation.strengths[1]}\n\nAreas to improve:\n• ${evaluation.gaps[0]}`,
        `Good news! We found a verified ${evaluation.company} employee who ${matchReason}.\n\nReply ASK (or "go ahead") to send them an anonymous referral request (your contact details stay hidden until they say YES), or attach your PDF CV / reply TIPS for a full CV review first.`,
      ];
    }

    return [
      "That doesn't look like a job link. Send a link starting with https://, or paste the role and company (for example: Product Designer at Acme — Figma, UX research).",
    ];
  }

  const earlyRoleIntent = detectRoleIntent(text);
  if (req.seekerPhone && (cmd === "START" || earlyRoleIntent === "referrer")) {
    markReferrerOptedInByPhone(req.seekerPhone);
  }

  const verifiedReferrer = req.seekerPhone
    ? getVerifiedReferrerByPhone(req.seekerPhone)
    : undefined;
  const anyReferrer = req.seekerPhone ? getReferrerByPhoneAnyStatus(req.seekerPhone) : undefined;

  const referrerWelcomeBack = (ref: ReferrerRecord) =>
    `Welcome back, ${ref.name}! You are active as an insider for ${ref.company}. We will text you automatically when a candidate matches your background (max ${ref.monthlyLimit}/month) — you just reply YES, FLAG, or NO.\n\nCommands:\n• QUEUE — check waiting candidates at ${ref.company} right now\n• DEMO — practice with a sample candidate request\n• Text SEEK if you're looking for a job yourself`;

  const buildPendingReferrerStatus = (ref: ReferrerRecord): string => {
    if (ref.verificationMethod === "linkedin") {
      return `Hi ${ref.name}! Your LinkedIn referrer profile for ${ref.company} is in quick manual review so candidates stay safe (or verify your work email at ${PUBLIC_ORIGIN}/refer for instant activation).\n\nMeanwhile, reply DEMO to practice with a sample candidate card, or SEEK if you're looking for a job yourself.`;
    }
    return `Hi ${ref.name}! Your ${ref.company} registration is still waiting for your 6-digit work-email code at ${PUBLIC_ORIGIN}/refer.\n\nOnce verified, we'll text you matching candidates automatically (or reply DEMO to try a sample referral right now, or SEEK to look for a job).`;
  };

  function startInsiderDemo(): BrainResponse {
    const demoCompany = verifiedReferrer?.company ?? anyReferrer?.company ?? "Acme";
    const demoSchool = verifiedReferrer?.schools[0] ?? anyReferrer?.schools[0] ?? "LUMS";
    const demoProfile: SeekerProfile = {
      name: "Sample Candidate",
      school: demoSchool,
      employer: "Careem",
    };
    const demoJob: JobEvaluation = {
      title: "Product Manager",
      company: demoCompany,
      fitPercent: 86,
      strengths: [
        "4+ years shipping B2B & consumer products",
        "Strong cross-functional delivery & SQL analytics",
        `Shared background (${demoSchool})`,
      ],
      gaps: ["Enterprise stakeholder scale"],
      cvTip: "Highlight measurable product launch metrics in bullet #1.",
      matchedBy: "school",
      matchedValue: demoSchool,
    };
    session.profile = demoProfile;
    session.job = demoJob;
    session.stage = "sent";
    session.referralStatus = "pending";
    const card = buildReferrerPreview(demoProfile, demoJob);
    return finish([
      `Here's a live practice candidate card for ${demoCompany} (nothing real is sent):\n\n${card}`,
    ]);
  }

  function handleInsiderQueue(): BrainResponse {
    if (!verifiedReferrer) {
      if (anyReferrer && !anyReferrer.verified) {
        return finish([buildPendingReferrerStatus(anyReferrer)]);
      }
      return finish([
        `To see waiting candidates at your company, verify once at ${PUBLIC_ORIGIN}/refer (takes 30 seconds). Want to see how a referral card looks first? Reply DEMO — or reply SEEK to look for a job yourself.`,
      ]);
    }

    // 1. Check if there is already a live pending referral request for this referrer's phone
    const existingPending = req.seekerPhone
      ? findPendingReferralForReferrerPhone(req.seekerPhone)
      : undefined;
    if (existingPending) {
      const preview = buildReferrerPreview(
        {
          name: existingPending.seekerName,
          school: existingPending.seekerSchool,
          employer: existingPending.seekerEmployer,
        },
        {
          title: existingPending.jobTitle,
          company: existingPending.jobCompany,
          fitPercent: existingPending.fitPercent,
          strengths: existingPending.strengths,
          gaps: existingPending.gaps,
          cvTip: "",
          matchedBy: existingPending.matchedBy,
          matchedValue: existingPending.matchedValue,
        },
      );
      return finish([
        `You have 1 pending referral request at ${verifiedReferrer.company}:\n\n${preview}`,
      ]);
    }

    // 2. Otherwise check if any job seeker is waiting for this referrer's company and promote them!
    const waiting = findWaitingSeekersForCompany(verifiedReferrer.company);
    const nextSeeker = waiting[0];
    if (nextSeeker) {
      const sharedSchool = verifiedReferrer.schools.find(
        (s) => s.trim().toLowerCase() === nextSeeker.seekerSchool.trim().toLowerCase(),
      );
      const matchedBy: "school" | "employer" = sharedSchool ? "school" : "employer";
      const matchedValue = sharedSchool ?? nextSeeker.seekerEmployer;
      createReferralRequest({
        seekerSessionId: nextSeeker.sessionId,
        ...(nextSeeker.seekerChatId ? { seekerChatId: nextSeeker.seekerChatId } : {}),
        ...(nextSeeker.seekerPhone ? { seekerPhone: nextSeeker.seekerPhone } : {}),
        seekerName: nextSeeker.seekerName,
        seekerSchool: nextSeeker.seekerSchool,
        seekerEmployer: nextSeeker.seekerEmployer,
        referrer: verifiedReferrer,
        jobTitle: nextSeeker.jobTitle,
        jobCompany: verifiedReferrer.company,
        ...(nextSeeker.jobUrl ? { jobUrl: nextSeeker.jobUrl } : {}),
        fitPercent: nextSeeker.fitPercent,
        strengths: nextSeeker.strengths,
        gaps: nextSeeker.gaps,
        matchedBy,
        matchedValue,
      });
      removeWaitingSeekerById(nextSeeker.id);
      const preview = buildReferrerPreview(
        {
          name: nextSeeker.seekerName,
          school: nextSeeker.seekerSchool,
          employer: nextSeeker.seekerEmployer,
        },
        {
          title: nextSeeker.jobTitle,
          company: verifiedReferrer.company,
          fitPercent: nextSeeker.fitPercent,
          strengths: nextSeeker.strengths,
          gaps: nextSeeker.gaps,
          cvTip: "",
          matchedBy,
          matchedValue,
        },
      );
      return finish([
        `Found ${waiting.length} waiting candidate(s) for ${verifiedReferrer.company}! Here is the first anonymized summary:\n\n${preview}`,
      ]);
    }

    return finish([
      `No candidates are waiting for ${verifiedReferrer.company} right now (0 pending). As soon as a job seeker checks a ${verifiedReferrer.company} role, I'll text you their anonymous summary automatically.\n\nWant to practice how YES / FLAG / NO work right now? Reply DEMO (or SEEK to look for a job yourself).`,
    ]);
  }

  // Global trust & safety commands
  if (cmd === "STOP" || cmd === "UNSUBSCRIBE" || cmd === "PARAR") {
    session.optedOut = true;
    delete session.awaitingFeedback;
    delete session.fitCardPending;
    if (req.seekerPhone) {
      markReferrerOptedOutByPhone(req.seekerPhone);
    }
    return finish([localizedStopReply(activeLocale)]);
  }

  if (cmd === "REPORT" || isSuspiciousPaymentMessage(text)) {
    session.reported = true;
    delete session.fitCardPending;
    return finish([
      "Thanks for telling us. Referrals on Vouch are always free — never pay anyone for a referral. We have flagged this for review, and you can reply REPORT anytime to restrict a suspicious account.",
    ]);
  }

  if (cmd === "DELETE") {
    delete session.profile;
    delete session.partialProfile;
    delete session.pendingJobText;
    delete session.pendingJobUrl;
    delete session.job;
    delete session.referralStatus;
    delete session.optedOut;
    delete session.awaitingFeedback;
    delete session.fitCardPending;
    delete session.activeRole;
    session.stage = "idle";
    deleteSeekerProfile(sessionId);
    if (req.seekerPhone) deleteSeekerProfile(req.seekerPhone);
    deleteWaitingSeekersBySessionOrPhone(sessionId, req.seekerPhone);
    const deletedReferrer = req.seekerPhone ? deleteReferrerByPhone(req.seekerPhone) : false;
    return finish([
      deletedReferrer
        ? "Done. Your Vouch profile, CV, referrer registration, and conversation data have been permanently deleted. Text START anytime if you want to begin again."
        : "Done. Your Vouch profile, CV, and conversation data have been deleted. Text START anytime if you want to begin again.",
    ]);
  }

  function parseBareSkillsList(raw: string): { skills: string[]; raw: string } | null {
    if (!session.profile) return null;
    if (session.stage !== "awaiting_job" && session.stage !== "awaiting_ask") return null;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 240 || trimmed.includes("\n") || extractFirstUrl(trimmed)) {
      return null;
    }
    if (/\bat\b/i.test(trimmed)) return null;
    const parts = trimmed
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length < 2 || parts.some((p) => p.length > 36)) return null;
    const skillKeywordRe =
      /\b(react|typescript|javascript|python|java|sql|figma|ux|ui|sap|excel|node|aws|gcp|docker|kubernetes|tailwind|jest|vitest|next\.?js|vue|angular|graphql|html|css|git|ci\/cd|product|analytics|salesforce|hubspot|crm|marketing|agile|scrum|tableau|power\s*bi|frontend|backend|fullstack|design|research|prototyping|management|operations|recruiting|sales|years?|yrs?)\b/i;
    const looksLikeSkills = parts.length >= 3 || skillKeywordRe.test(trimmed);
    if (!looksLikeSkills) return null;
    return { skills: parts.slice(0, 16), raw: trimmed };
  }

  // v0.5 SKILLS command (plus bare comma-separated skill lists after onboarding, e.g. "React, TypeScript, Figma")
  const skillsCmd = parseSkillsCommand(text) ?? parseBareSkillsList(text);
  if (skillsCmd) {
    if (skillsCmd.skills.length === 0) {
      return finish([
        "Send your main skills separated by commas — for example: SKILLS: React, TypeScript, Figma, 2 yrs frontend.",
      ]);
    }
    const saved = upsertSeekerProfile({
      key: seekerProfileKey,
      ...(session.profile?.name ? { name: session.profile.name } : {}),
      ...(session.profile?.school ? { schools: [session.profile.school] } : {}),
      ...(session.profile?.employer ? { employers: [session.profile.employer] } : {}),
      skills: skillsCmd.skills,
      cvSummary: skillsCmd.raw,
    });
    const skillList = saved?.skills.join(", ") ?? skillsCmd.skills.join(", ");

    // If they already sent a job, immediately recalculate an honest personalized fit report!
    if (session.job && session.profile) {
      const proStatus = getProEntitlement(seekerProfileKey);
      const refreshedReport = analyzeFitDeterministically({
        seekerName: session.profile.name,
        school: session.profile.school,
        employer: session.profile.employer,
        ...(saved?.schools.length ? { extraSchools: saved.schools } : {}),
        ...(saved?.employers.length ? { extraEmployers: saved.employers } : {}),
        skills: saved?.skills ?? skillsCmd.skills,
        ...(saved?.cvSummary ? { cvSummary: saved.cvSummary } : {}),
        jobTitle: session.job.title,
        jobCompany: session.job.company,
        ...(session.job.description ? { jobDescription: session.job.description } : {}),
        proUnlocked: proStatus.active,
      });
      session.job.fitReport = refreshedReport;
      if (refreshedReport.score !== null) session.job.fitPercent = refreshedReport.score;
      session.job.strengths = refreshedReport.strengths.map((s) => s.title);
      session.job.gaps = refreshedReport.improvements.map((i) => i.title);
      session.job.cvTip = refreshedReport.cvSuggestion.action;
      session.fitCardPending = true;
      return finish(
        [
          `Saved your skills (${skillList})!`,
          formatFitReportForText(refreshedReport, {
            ...(proStatus.active ? { proCreditsRemaining: proStatus.creditsRemaining } : {}),
            includeAskPrompt: session.stage === "awaiting_ask",
          }),
        ],
        {
          fitReport: refreshedReport,
          proCredits: proStatus.creditsRemaining,
        },
      );
    }

    return finish([
      `Saved your skills (${skillList})! Now send a job link (or paste a role & company) for an honest Smarter Fit assessment — or update your full CV anytime at ${PUBLIC_ORIGIN}/profile.`,
    ]);
  }

  // v0.5.5 PRO command: show active credits if already granted; otherwise keep Pro coming soon (payments paused)
  if (isProCommand(text)) {
    const proStatus = getProEntitlement(seekerProfileKey);
    if (proStatus.active) {
      return finish(
        [
          `Your Vouch Pro Fit Pack is active! You have ${proStatus.creditsRemaining} of ${proStatus.totalPurchased} full AI fit reports left.\n\nSend any job link or reply TIPS on your current role to use a Pro report. Referrals and matching stay free.`,
        ],
        { proCredits: proStatus.creditsRemaining },
      );
    }

    return finish(
      [
        `Vouch Pro is coming soon — right now all Smarter Fit CV reviews, TIPS, and referrals are 100% free!\n\nAttach your PDF CV here (or text "SKILLS: ...") and send any job link to get your full fit report.`,
      ],
      { proCredits: 0 },
    );
  }

  // Product experience feedback capture (FEEDBACK or follow-up message after bare FEEDBACK)
  const feedbackCmd = parseFeedbackCommand(text);
  if (feedbackCmd) {
    if (feedbackCmd.inlineText.length > 0) {
      delete session.awaitingFeedback;
      recordUserFeedback({
        message: feedbackCmd.inlineText,
        role: session.activeRole ?? (verifiedReferrer ? "referrer" : "seeker"),
        sessionId,
      });
      return finish([
        "Thanks for your feedback! 💙 Our team reads every note and uses it to improve Vouch.",
      ]);
    }
    session.awaitingFeedback = true;
    return finish([
      "We'd love your honest feedback on Vouch! Reply with one message about what worked or what felt confusing.",
    ]);
  }

  if (session.awaitingFeedback && cmd !== "START" && !detectRoleIntent(text)) {
    delete session.awaitingFeedback;
    recordUserFeedback({
      message: text,
      role: session.activeRole ?? (verifiedReferrer ? "referrer" : "seeker"),
      sessionId,
    });
    return finish([
      "Thanks for your feedback! 💙 Our team reads every note and uses it to improve Vouch.",
    ]);
  }

  // Side questions ("is this free?", "is my CV private?", "which companies?") keep current stage intact
  const sideQuestion = detectSideQuestion(text);
  if (sideQuestion) {
    return finish([buildSideQuestionAnswer(sideQuestion, session.stage)]);
  }

  // Insider self-service commands: DEMO (practice card) & QUEUE / STATUS / "how do I refer?"
  if (
    cmd === "DEMO" ||
    cmd === "SAMPLE" ||
    cmd === "PRACTICE" ||
    /\b(try\s+a\s+demo|practice\s+referral|sample\s+candidate|test\s+referral)\b/i.test(text)
  ) {
    session.activeRole = "referrer";
    delete session.optedOut;
    delete session.awaitingFeedback;
    return startInsiderDemo();
  }

  if (
    cmd === "QUEUE" ||
    cmd === "CANDIDATES" ||
    cmd === "WAITING" ||
    cmd === "MATCHES" ||
    cmd === "STATUS" ||
    /\b(how\s+do\s+i\s+refer|how\s+to\s+refer|who\s+can\s+i\s+refer|any\s+candidates|waiting\s+candidates|see\s+candidates|check\s+queue|refer\s+people\s+already)\b/i.test(
      text,
    )
  ) {
    session.activeRole = "referrer";
    delete session.optedOut;
    delete session.awaitingFeedback;
    return handleInsiderQueue();
  }

  // Dual-identity role switcher: SEEK / REFER / HIRE (PILOT) & natural phrases — never wipes saved profile
  const roleIntent = earlyRoleIntent;
  if (roleIntent === "referrer") {
    session.activeRole = "referrer";
    delete session.optedOut;
    delete session.awaitingFeedback;
    if (verifiedReferrer) {
      return finish([referrerWelcomeBack(verifiedReferrer)]);
    }
    if (anyReferrer && !anyReferrer.verified) {
      return finish([buildPendingReferrerStatus(anyReferrer)]);
    }
    return finish([
      `Awesome — keep 100% of your company's official referral bonus ($1k–$5k+) on your terms! Sign up once at ${PUBLIC_ORIGIN}/refer with your work email (permanently deleted after 1 code) or LinkedIn.\n\nHow it works: Vouch automatically texts you when a vetted candidate matches your company — you don't need to search. Just reply YES (submit via your company portal), FLAG (pass anonymously to Talent Sourcing), or NO.\n\nReply DEMO to preview a sample candidate card right now, or SEEK to look for a job yourself. (In-house Talent Sourcer or HR? Text HIRE or visit ${PUBLIC_ORIGIN}/employers.)`,
    ]);
  }

  if (roleIntent === "recruiter") {
    session.activeRole = "recruiter";
    session.stage = "pilot_intake";
    delete session.optedOut;
    delete session.awaitingFeedback;
    return finish([
      "Welcome to the Vouch Founding Partner Pilot ($49 one-time, runs until Mar 31, 2027) for in-house Talent Sourcers & hiring teams. Reply with your company name and work email to receive anonymized, AI-vetted & employee-FLAGged candidate shortlists.",
    ]);
  }

  if (roleIntent === "seeker") {
    session.activeRole = "seeker";
    delete session.optedOut;
    delete session.awaitingFeedback;
    if (session.profile) {
      session.stage = "awaiting_job";
      return finish([
        `Switched to job seeker mode, ${session.profile.name}! Your profile (${session.profile.school}, ${session.profile.employer}) is still saved. Send me a job link whenever you're ready.`,
      ]);
    }
    session.stage = "onboarding";
    delete session.partialProfile;
    return finish([
      "Switched to job seeker mode! First, what's your name, the last place you studied, and your most recent employer?",
    ]);
  }

  // Referrer commands (YES / FLAG / NO — exact or natural phrasing) when a referral request is pending
  const referrerIntent = detectReferrerDecisionIntent(text);
  if (
    (role === "referrer" || session.activeRole === "referrer" || session.stage === "sent") &&
    referrerIntent
  ) {
    // 1. If this phone has a real pending referral request in the persistent store (e.g. promoted via QUEUE), resolve it for real!
    if (req.seekerPhone) {
      const realPending = findPendingReferralForReferrerPhone(req.seekerPhone);
      if (realPending) {
        const resolved = handleRealReferrerDecision({
          referrerPhone: req.seekerPhone,
          decision: referrerIntent,
        });
        if (resolved) {
          return finish([resolved.referrerReply], {
            seekerNotification: resolved.seekerNotify.text,
          });
        }
      }
    }

    if (session.stage !== "sent" || !session.job || !session.profile) {
      return finish([
        "There is no active candidate request waiting for your reply yet — YES, FLAG, and NO answer a candidate card after Vouch sends one.\n\n• Reply QUEUE to check waiting candidates at your company\n• Reply DEMO to practice with a sample candidate card right now\n• Reply SEEK if you're looking for a job yourself",
      ]);
    }

    const company = session.job.company;
    if (referrerIntent === "YES") {
      session.stage = "referred";
      session.referralStatus = "approved";
      const referrerReply = [
        "Thank you for helping! 🎉",
        "",
        `Here are ${session.profile.name}'s details and CV through a secure link (sample preview).`,
        `Please submit the candidate through ${company}'s official referral portal so your company's referral policy and bonus process are respected.`,
        "",
        "You have earned a Connector badge!",
      ].join("\n");
      const seekerNotification = `Great news! 🎉 Your ${company} connection has agreed to refer you.\n\nYour next step is to follow up through ${company}'s application process.`;
      return finish([referrerReply, seekerNotification], { seekerNotification });
    }

    if (referrerIntent === "FLAG") {
      session.stage = "flagged";
      session.referralStatus = "flagged";
      const referrerReply = [
        "Thanks! Here is a secure anonymized Fit Card link you can forward to your Talent Sourcing team (zero personal endorsement made): https://vouch.app/summary/sample-private",
        "It shows the candidate's summary and fit — never their contact details or CV. Your Talent Sourcer can reach out through Vouch.",
      ].join("\n\n");
      const seekerNotification = `Update: Your anonymized profile summary was passed to ${company}'s Talent Sourcing team. Your contact details remain private.`;
      return finish([referrerReply, seekerNotification], { seekerNotification });
    }

    // referrerIntent === "NO"
    session.stage = "declined";
    session.referralStatus = "declined";
    const referrerReply =
      "No problem — thanks for letting us know. We'll update the candidate politely.";
    const seekerNotification = `Your ${company} connection can't help with this role right now. Send another job link or check /companies for more connector companies.`;
    return finish([referrerReply, seekerNotification], { seekerNotification });
  }

  // Explicit language switch command (PT / ES / EN) or START (or localized greeting on idle)
  if (detectedLocale?.explicitSwitch) {
    delete session.optedOut;
    if (session.stage === "idle") {
      session.activeRole = "seeker";
      session.stage = "onboarding";
    }
    return finish([localizedGreeting(activeLocale)]);
  }

  // Explicit START: recognize verified referrers first without forcing seeker onboarding
  if (cmd === "START") {
    delete session.optedOut;
    delete session.awaitingFeedback;
    if (verifiedReferrer && session.activeRole !== "seeker") {
      session.activeRole = "referrer";
      return finish([referrerWelcomeBack(verifiedReferrer)]);
    }
    session.activeRole = "seeker";
    session.stage = "onboarding";
    delete session.job;
    delete session.partialProfile;
    delete session.pendingJobText;
    delete session.referralStatus;
    return finish([localizedGreeting(activeLocale)]);
  }

  // If currently in referrer mode and they paste a job link, switch smoothly to seeker mode without wiping anything
  if (session.activeRole === "referrer") {
    const pastedUrl = extractFirstUrl(text);
    if (pastedUrl) {
      session.activeRole = "seeker";
      if (session.profile) {
        return finish(evaluateJobInput(session, session.profile, text, req));
      }
      session.stage = "onboarding";
      session.pendingJobText = text;
      return finish([
        "Got your job link! Switching to job seeker mode — first, what's your name, the last place you studied, and your most recent employer?",
      ]);
    }
    if (verifiedReferrer) {
      return finish([referrerWelcomeBack(verifiedReferrer)]);
    }
    if (anyReferrer && !anyReferrer.verified) {
      return finish([buildPendingReferrerStatus(anyReferrer)]);
    }
    return finish([
      `You're set up to refer candidates — once you verify at ${PUBLIC_ORIGIN}/refer, Vouch automatically texts you when a matching job seeker applies to your company (you just reply YES, FLAG, or NO).\n\n• Reply DEMO to preview a sample candidate card right now\n• Reply SEEK if you're looking for a job yourself`,
    ]);
  }

  switch (session.stage) {
    case "idle": {
      // Verified referrer greeting from idle -> welcome back as insider (don't force seeker onboarding!)
      if (verifiedReferrer && isGreetingOrStart(text) && !extractFirstUrl(text)) {
        session.activeRole = "referrer";
        return finish([referrerWelcomeBack(verifiedReferrer)]);
      }

      // Auto-start if user pastes a job link right away — save it so we evaluate it right after onboarding
      const firstUrl = extractFirstUrl(text);
      if (firstUrl) {
        session.activeRole = "seeker";
        session.stage = "onboarding";
        session.pendingJobText = text;
        delete session.partialProfile;
        return finish([
          "Got your job link! 👋 Before I check your fit and connections, what's your name, the last place you studied, and your most recent employer?",
        ]);
      }

      // Auto-start if user opens with a full or partial intro ("Hi I'm Ali from LUMS, worked at Careem")
      const introFields = extractOnboardingFields(text);
      if (introFields.name && introFields.school && introFields.employer) {
        session.activeRole = "seeker";
        session.profile = {
          name: introFields.name,
          school: introFields.school,
          employer: introFields.employer,
        };
        delete session.partialProfile;
        session.stage = "awaiting_job";
        if (isLinq) recordSeekerOnboarded(sessionId);
        return finish([
          `Thanks, ${introFields.name}! Now send me a job link. Tip: jobs at our connector companies (/companies) have the best chance of a match.`,
        ]);
      }

      // Auto-start on natural greetings ("hi", "hey", "hello", "olá", "oi", "hola")
      if (isGreetingOrStart(text) || detectedLocale?.isGreeting) {
        session.activeRole = "seeker";
        session.stage = "onboarding";
        delete session.partialProfile;
        return finish([localizedGreeting(activeLocale)]);
      }

      return finish([
        "Hi! Text START (or SEEK for a job, REFER to help others, HIRE for the employer pilot) to begin. 🙂",
      ]);
    }

    case "pilot_intake": {
      recordPilotLead(sessionId, text);
      session.stage = "idle";
      return finish([
        `Thanks! We saved your Founding Partner Pilot request. Our team will reach out shortly, and your employees can already verify their work email at ${PUBLIC_ORIGIN}/refer.`,
      ]);
    }

    case "onboarding": {
      // If they send a job link during onboarding, save it and finish collecting missing details
      if (extractFirstUrl(text)) {
        session.pendingJobText = text;
        return finish([
          `Saved that job link! ${buildMissingOnboardingPrompt(session.partialProfile ?? {})}`,
        ]);
      }

      const merged = extractOnboardingFields(text, session.partialProfile ?? {});
      session.partialProfile = merged;

      if (!merged.name || !merged.school || !merged.employer) {
        return finish([buildMissingOnboardingPrompt(merged)]);
      }

      session.profile = {
        name: merged.name,
        school: merged.school,
        employer: merged.employer,
      };
      delete session.partialProfile;
      session.stage = "awaiting_job";
      if (isLinq) recordSeekerOnboarded(sessionId);

      // If they sent a job link earlier, evaluate it right away without making them paste it twice
      if (session.pendingJobText) {
        const queuedJob = session.pendingJobText;
        delete session.pendingJobText;
        const jobReplies = evaluateJobInput(session, session.profile, queuedJob, req);
        return finish([`Thanks, ${merged.name}! Checking the job link you sent…`, ...jobReplies]);
      }

      return finish([localizedPostOnboarding(activeLocale, merged.name)]);
    }

    case "awaiting_job":
    case "awaiting_paste": {
      const profile = session.profile ?? {
        name: "Candidate",
        school: "LUMS",
        employer: "Careem",
      };

      // Allow TIPS (exact or natural) if a previous job was already evaluated (e.g. no-connection flow)
      if (detectSeekerActionIntent(text) === "TIPS" && session.job) {
        const stored = getSeekerProfile(seekerProfileKey) ?? getSeekerProfile(sessionId);
        const creditUse = consumeProFitCredit(seekerProfileKey);
        const report = analyzeFitDeterministically({
          seekerName: profile.name,
          school: profile.school,
          employer: profile.employer,
          ...(stored?.schools.length ? { extraSchools: stored.schools } : {}),
          ...(stored?.employers.length ? { extraEmployers: stored.employers } : {}),
          ...(stored?.skills.length ? { skills: stored.skills } : {}),
          ...(stored?.cvSummary ? { cvSummary: stored.cvSummary } : {}),
          jobTitle: session.job.title,
          jobCompany: session.job.company,
          ...(session.job.description ? { jobDescription: session.job.description } : {}),
          proUnlocked: creditUse.consumed,
        });
        session.job.fitReport = report;
        session.fitCardPending = true;
        return finish(
          [
            formatFitReportForText(report, {
              ...(creditUse.consumed ? { proCreditsRemaining: creditUse.creditsRemaining } : {}),
            }),
          ],
          {
            fitReport: report,
            proCredits: creditUse.creditsRemaining,
          },
        );
      }

      return finish(evaluateJobInput(session, profile, text, req));
    }

    case "awaiting_ask": {
      if (!session.job || !session.profile) {
        session.stage = "awaiting_job";
        return finish(["Please send a job link so I can check your fit and connections."]);
      }

      // If they paste a different job link right here, evaluate the new job seamlessly
      if (extractFirstUrl(text)) {
        return finish(evaluateJobInput(session, session.profile, text, req));
      }

      const seekerIntent = detectSeekerActionIntent(text);
      if (seekerIntent === "TIPS") {
        const stored = getSeekerProfile(seekerProfileKey) ?? getSeekerProfile(sessionId);
        const creditUse = consumeProFitCredit(seekerProfileKey);
        const report = analyzeFitDeterministically({
          seekerName: session.profile.name,
          school: session.profile.school,
          employer: session.profile.employer,
          ...(stored?.schools.length ? { extraSchools: stored.schools } : {}),
          ...(stored?.employers.length ? { extraEmployers: stored.employers } : {}),
          ...(stored?.skills.length ? { skills: stored.skills } : {}),
          ...(stored?.cvSummary ? { cvSummary: stored.cvSummary } : {}),
          jobTitle: session.job.title,
          jobCompany: session.job.company,
          ...(session.job.description ? { jobDescription: session.job.description } : {}),
          proUnlocked: creditUse.consumed,
        });
        session.job.fitReport = report;
        session.fitCardPending = true;
        return finish(
          [
            formatFitReportForText(report, {
              ...(creditUse.consumed ? { proCreditsRemaining: creditUse.creditsRemaining } : {}),
              includeAskPrompt: true,
            }),
          ],
          {
            fitReport: report,
            proCredits: creditUse.creditsRemaining,
          },
        );
      }
      if (seekerIntent === "ASK") {
        session.stage = "sent";
        session.referralStatus = "pending";
        const referrerPreview = buildReferrerPreview(session.profile, session.job);

        let realReferrerDispatch: ReferrerDispatch | undefined;
        if (session.job.realReferrer && session.job.matchedBy && session.job.matchedValue) {
          const created = createReferralRequest({
            seekerSessionId: sessionId,
            ...(req.seekerChatId ? { seekerChatId: req.seekerChatId } : {}),
            ...(req.seekerPhone ? { seekerPhone: req.seekerPhone } : {}),
            seekerName: session.profile.name,
            seekerSchool: session.profile.school,
            seekerEmployer: session.profile.employer,
            referrer: session.job.realReferrer,
            jobTitle: session.job.title,
            jobCompany: session.job.company,
            ...(session.job.url ? { jobUrl: session.job.url } : {}),
            fitPercent: session.job.fitPercent,
            strengths: session.job.strengths,
            gaps: session.job.gaps,
            matchedBy: session.job.matchedBy,
            matchedValue: session.job.matchedValue,
          });
          realReferrerDispatch = {
            requestId: created.id,
            toPhone: created.referrerPhone,
            text: referrerPreview,
          };
        }

        const simSuffix =
          isLinq || realReferrerDispatch
            ? ""
            : " (In this simulation, you can also test the referrer's side by replying YES, FLAG, or NO.)";
        return finish(
          [
            `Done! ✅ Your referral request has been sent.\n\nYour contact details and CV remain private until the employee agrees.\n\nI'll notify you when they respond.${simSuffix}`,
          ],
          {
            referrerPreview,
            ...(realReferrerDispatch ? { realReferrerDispatch } : {}),
          },
        );
      }
      return finish([
        'Reply ASK (or "go ahead") to request the referral, or TIPS to improve your fit first.',
      ]);
    }

    case "sent":
      return finish([
        `Your request is with your ${session.job?.company ?? "company"} connection. Reply YES, FLAG, or NO to test the referrer response, or text START for a new role.`,
      ]);

    case "referred":
    case "flagged":
    case "declined":
      if (extractFirstUrl(text) && session.profile) {
        return finish(evaluateJobInput(session, session.profile, text, req));
      }
      return finish([
        "This referral flow is complete. Send another job link or START to try a new role, or check /companies for more connector companies.",
      ]);
  }
}

export type RealReferrerDecisionResult = {
  request: ReferralRequestRecord;
  decision: "YES" | "FLAG" | "NO";
  referrerReply: string;
  seekerNotify: {
    chatId?: string;
    phone?: string;
    text: string;
  };
};

/**
 * Resolves a live verified referrer's YES / FLAG / NO text reply and builds both
 * the referrer's confirmation (with consent-gated or contact-free link) and the seeker's update.
 */
export function handleRealReferrerDecision(params: {
  referrerPhone: string;
  decision: "YES" | "FLAG" | "NO";
  nowMs?: number;
}): RealReferrerDecisionResult | null {
  const pending = findPendingReferralForReferrerPhone(params.referrerPhone);
  if (!pending) return null;

  const resolved = resolveReferralRequest(pending.id, params.decision, params.nowMs);
  if (!resolved) return null;

  recordTurn("referrer", params.decision, [resolved.seekerName]);

  const seekerSession = sessions.get(resolved.seekerSessionId);
  const company = resolved.jobCompany;
  let referrerReply: string;
  let seekerText: string;

  if (params.decision === "YES") {
    if (seekerSession) {
      seekerSession.stage = "referred";
      seekerSession.referralStatus = "approved";
    }
    const handoffUrl = `${PUBLIC_ORIGIN}/api/referrals/handoff?token=${resolved.handoffToken}`;
    referrerReply = [
      "Thank you for helping! 🎉",
      "",
      `Here are ${resolved.seekerName}'s details through a secure link: ${handoffUrl}`,
      `Please submit the candidate through ${company}'s official referral portal so your company's referral policy and bonus process are respected.`,
      "",
      "You have earned a Connector badge!",
    ].join("\n");
    seekerText = `Great news! 🎉 Your ${company} connection has agreed to refer you.\n\nYour next step is to follow up through ${company}'s official application process.`;
  } else if (params.decision === "FLAG") {
    if (seekerSession) {
      seekerSession.stage = "flagged";
      seekerSession.referralStatus = "flagged";
    }
    const summaryUrl = `${PUBLIC_ORIGIN}/api/referrals/summary?token=${resolved.summaryToken}`;
    referrerReply = [
      `Thanks! Here is a secure anonymized Fit Card link you can forward to your Talent Sourcing team (zero personal endorsement made): ${summaryUrl}`,
      "It shows the candidate's summary and fit — never their contact details or CV. Your Talent Sourcer can contact the candidate through Vouch.",
    ].join("\n\n");
    seekerText = `Your anonymized profile summary was passed to ${company}'s Talent Sourcing team. Your contact details remain private.`;
  } else {
    if (seekerSession) {
      seekerSession.stage = "declined";
      seekerSession.referralStatus = "declined";
    }
    const alternate = findVerifiedReferrerMatch({
      companyName: resolved.jobCompany,
      companyDomainHint: resolved.companyDomain,
      seekerSchool: resolved.seekerSchool,
      seekerEmployer: resolved.seekerEmployer,
      excludeReferrerIds: [resolved.referrerId],
    });
    referrerReply = "No problem — thanks for replying. We won't share anything about you.";
    seekerText = alternate
      ? `This ${company} connection can't help right now, but we found another verified connection at ${company}. Reply START to try again.`
      : `Your ${company} connection can't help right now. Check ${PUBLIC_ORIGIN}/companies for other connector companies, or send another job link.`;
  }

  recordTurn("vouch", seekerText, [resolved.seekerName]);

  const seekerNotify: RealReferrerDecisionResult["seekerNotify"] = {
    text: seekerText,
  };
  if (resolved.seekerChatId) seekerNotify.chatId = resolved.seekerChatId;
  if (resolved.seekerPhone) seekerNotify.phone = resolved.seekerPhone;

  return {
    request: resolved,
    decision: params.decision,
    referrerReply,
    seekerNotify,
  };
}

/**
 * Optional async AI enrichment for Smarter Fit TIPS reports when GEMINI_API_KEY is configured.
 * Falls back transparently to the already-computed deterministic report if offline or unconfigured.
 */
export async function enrichBrainResponseWithAI(
  req: BrainRequest,
  res: BrainResponse,
  deps?: { apiKey?: string; fetchImpl?: typeof fetch },
): Promise<BrainResponse> {
  if (!res.fitReport) return res;
  const session = sessions.get(res.sessionId);
  if (!session?.profile || !session.job) return res;

  const seekerProfileKey = req.seekerPhone ?? res.sessionId;
  const stored = getSeekerProfile(seekerProfileKey) ?? getSeekerProfile(res.sessionId);
  const aiReport = await generateSmartFitReport(
    {
      seekerName: session.profile.name,
      school: session.profile.school,
      employer: session.profile.employer,
      ...(stored?.schools.length ? { extraSchools: stored.schools } : {}),
      ...(stored?.employers.length ? { extraEmployers: stored.employers } : {}),
      ...(stored?.skills.length ? { skills: stored.skills } : {}),
      ...(stored?.cvSummary ? { cvSummary: stored.cvSummary } : {}),
      jobTitle: session.job.title,
      jobCompany: session.job.company,
      ...(session.job.description ? { jobDescription: session.job.description } : {}),
      proUnlocked: res.fitReport.proUnlocked,
    },
    deps,
  );

  if (aiReport.source !== "ai") return res;
  session.job.fitReport = aiReport;
  if (aiReport.score !== null) session.job.fitPercent = aiReport.score;

  const formatted = formatFitReportForText(aiReport, {
    ...(res.fitReport.proUnlocked && res.proCredits !== undefined
      ? { proCreditsRemaining: res.proCredits }
      : {}),
    includeAskPrompt: session.stage === "awaiting_ask",
  });

  const nextReplies = [...res.replies];
  if (nextReplies.length > 0) {
    nextReplies[nextReplies.length - 1] = formatted;
  }

  return {
    ...res,
    replies: nextReplies,
    fitReport: aiReport,
  };
}

/**
 * Applies an extracted PDF/text CV directly to a seeker's session & stored profile
 * (never retaining raw PDF bytes). If the seeker already has an active job in their
 * session, immediately computes and returns a fresh personalized Smarter Fit report.
 */
export async function applyExtractedCvToSession(params: {
  sessionId: string;
  seekerPhone?: string;
  channel: "web" | "linq";
  fileName?: string;
  summary: string;
  skills: string[];
  schools: string[];
  employers: string[];
  aiApiKey?: string;
  fetchImpl?: typeof fetch;
}): Promise<BrainResponse> {
  const session = getOrCreateSession(params.sessionId);
  const profileKey = params.seekerPhone ?? params.sessionId;
  const isLinq = params.channel === "linq";

  const saved = upsertSeekerProfile({
    key: profileKey,
    ...(session.profile?.name ? { name: session.profile.name } : {}),
    schools: [...(session.profile?.school ? [session.profile.school] : []), ...params.schools],
    employers: [
      ...(session.profile?.employer ? [session.profile.employer] : []),
      ...params.employers,
    ],
    skills: params.skills,
    cvSummary: params.summary,
    ...(params.fileName ? { cvFileName: params.fileName } : {}),
  });

  // Also enrich session.profile if user uploaded CV before typing their intro
  if (!session.profile && (params.schools[0] || params.employers[0])) {
    session.profile = {
      name: saved?.name ?? "there",
      school: params.schools[0] ?? "Self-taught",
      employer: params.employers[0] ?? "Recent graduate",
    };
    if (session.stage === "idle" || session.stage === "onboarding") {
      session.stage = "awaiting_job";
      if (isLinq) recordSeekerOnboarded(params.sessionId);
    }
  }

  const fileLabel = params.fileName ? ` (${params.fileName})` : "";
  const skillSummary =
    saved && saved.skills.length > 0
      ? `Found ${saved.skills.length} skills: ${saved.skills.slice(0, 6).join(", ")}.`
      : "Read your CV summary (raw PDF discarded immediately for privacy).";

  const mask = session.profile?.name ? [session.profile.name] : [];
  recordTurn("seeker", `[Uploaded CV${fileLabel}]`, mask);

  // If the user already has a job in this session, immediately run a real Smarter Fit review!
  if (session.job && session.profile) {
    const proStatus = getProEntitlement(profileKey);
    // Re-check insider matching too, in case the CV added extra schools or past employers!
    const refreshedEval = evaluateJobAndMatch(
      session.profile,
      session.job.company,
      session.job.title,
      session.job.url,
      undefined,
      saved ?? undefined,
      session.job.description,
    );
    session.job = refreshedEval;
    if (refreshedEval.matchedBy && session.stage === "awaiting_job") {
      session.stage = "awaiting_ask";
    }

    const smartReport = await generateSmartFitReport(
      {
        seekerName: session.profile.name,
        school: session.profile.school,
        employer: session.profile.employer,
        ...(saved?.schools.length ? { extraSchools: saved.schools } : {}),
        ...(saved?.employers.length ? { extraEmployers: saved.employers } : {}),
        ...(saved?.skills.length ? { skills: saved.skills } : {}),
        ...(saved?.cvSummary ? { cvSummary: saved.cvSummary } : {}),
        jobTitle: session.job.title,
        jobCompany: session.job.company,
        ...(session.job.description ? { jobDescription: session.job.description } : {}),
        proUnlocked: proStatus.active,
      },
      {
        ...(params.aiApiKey ? { apiKey: params.aiApiKey } : {}),
        ...(params.fetchImpl ? { fetchImpl: params.fetchImpl } : {}),
      },
    );
    session.job.fitReport = smartReport;
    if (smartReport.score !== null) session.job.fitPercent = smartReport.score;
    session.fitCardPending = true;

    const replies = [
      `Got your CV${fileLabel}! ${skillSummary}`,
      formatFitReportForText(smartReport, {
        ...(proStatus.active ? { proCreditsRemaining: proStatus.creditsRemaining } : {}),
        includeAskPrompt: session.stage === "awaiting_ask",
      }),
    ];
    for (const r of replies) recordTurn("vouch", r, mask);

    return {
      ok: true,
      sessionId: params.sessionId,
      stage: session.stage,
      ...(session.activeRole ? { activeRole: session.activeRole } : {}),
      replies,
      fitReport: smartReport,
      proCredits: proStatus.creditsRemaining,
      simulation: !isLinq,
      privacyNotice:
        "Your raw PDF is discarded right after reading. Contact details remain private until a verified employee replies YES.",
    };
  }

  const nextPrompt = `Got your CV${fileLabel}! ${skillSummary}\n\nNow send any job link (LinkedIn or company careers) and I'll give you a real AI fit review against your CV and check for a verified insider.`;
  recordTurn("vouch", nextPrompt, mask);

  return {
    ok: true,
    sessionId: params.sessionId,
    stage: session.stage,
    ...(session.activeRole ? { activeRole: session.activeRole } : {}),
    replies: [nextPrompt],
    simulation: !isLinq,
    privacyNotice:
      "Your raw PDF is discarded right after reading. Contact details remain private until a verified employee replies YES.",
  };
}

/**
 * Generates & persists a zero-PII Shareable Anonymized Fit Card whenever a seeker gets a
 * Fit Report or checks a company with zero registered insiders yet (cold-start viral loop).
 */
export async function attachShareableFitCard(
  res: BrainResponse,
  deps?: { writeJson?: typeof writePersistentJson; seekerPhone?: string },
): Promise<BrainResponse> {
  const session = sessions.get(res.sessionId);
  if (!session?.job || !session.fitCardPending) return res;
  delete session.fitCardPending;

  if (session.optedOut || session.reported || res.stage === "idle") {
    return res;
  }

  const noInsiderYet = session.stage === "awaiting_job" && !session.job.matchedBy;
  const report = res.fitReport ?? (noInsiderYet ? session.job.fitReport : undefined);
  if (!report) return res;

  // Reuse an already-minted Fit Card for this job unless a fresher fitReport was just computed
  let shareUrl = session.job.fitCardUrl;
  if (!shareUrl || res.fitReport) {
    const profileKey = deps?.seekerPhone ?? res.sessionId;
    const stored = getSeekerProfile(profileKey) ?? getSeekerProfile(res.sessionId);
    const created = await createShareableFitCard(
      {
        report,
        ...(session.profile?.school ? { school: session.profile.school } : {}),
        ...(session.profile?.employer ? { employer: session.profile.employer } : {}),
        ...(session.profile?.name ? { seekerNameToScrub: session.profile.name } : {}),
        ...(stored?.skills.length ? { skills: stored.skills } : {}),
      },
      deps?.writeJson ? { writeJson: deps.writeJson } : undefined,
    );
    shareUrl = created.shareUrl;
    session.job.fitCardUrl = shareUrl;
  }

  const nextReplies = [...res.replies];
  if (noInsiderYet && nextReplies.length > 0 && shareUrl) {
    const lastIdx = nextReplies.length - 1;
    const current = nextReplies[lastIdx] ?? "";
    if (!current.includes("/card/")) {
      nextReplies[lastIdx] =
        `${current}\n\nShare your anonymized Fit Card with a connection or Talent Sourcer at ${report.company} (zero contact details shown): ${shareUrl}`;
    }
  }

  return {
    ...res,
    replies: nextReplies,
    fitCardUrl: shareUrl,
  };
}
