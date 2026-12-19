/**
 * Vouch v0.3 ("Both Sides") domain store:
 * - Verified referrer registration & work-email domain verification
 * - Live two-sided referral requests (seeker <-> verified referrer)
 * - Consent-gated handoff tokens (YES only) & contact-free recruiter summary tokens (FLAG)
 * - Employer Founding Partner PILOT leads
 * - Privacy-safe pitch metrics (seekers onboarded, requests sent, YES rate, reply time)
 *
 * Web-standards only (Cloudflare Workers + Vite + Vitest compatible).
 */

import { readPersistentJson, writePersistentJson } from "./persistent-store";
import { getServerEnv } from "./server-env";
import { signJsonToken, verifyJsonToken } from "./signed-token";
import { findRealCompany, isWorkEmail, type ConnectorCompany } from "./vouch-data";

export type VerificationMethod = "work_email" | "linkedin";

export type ReferrerRecord = {
  id: string;
  name: string;
  /** Never stored after verification; kept only transiently in memory before code delivery. */
  email?: string;
  /** Salted one-way SHA-256 hash of work email for deduplication without storing raw corporate emails. */
  emailHash?: string;
  /** Canonical LinkedIn profile URL when verified without a corporate work email. */
  linkedinUrl?: string;
  verificationMethod: VerificationMethod;
  company: string;
  companyDomain: string;
  role?: string;
  schools: string[];
  pastEmployers: string[];
  phone: string;
  monthlyLimit: 1 | 2;
  requestsThisMonth: number;
  verified: boolean;
  optedOut: boolean;
  verifyCode: string;
  /** One-way SHA-256 hash of referrerId + 6-digit code (never stored in plaintext in tokens). */
  verifyCodeHash?: string;
  verifyExpiresAt: number;
  createdAt: number;
  verifiedAt?: number;
};

export type ReferralStatus = "pending" | "approved" | "flagged" | "declined";

export type ReferralRequestRecord = {
  id: string;
  seekerSessionId: string;
  seekerChatId?: string;
  seekerPhone?: string;
  seekerName: string;
  seekerSchool: string;
  seekerEmployer: string;
  referrerId: string;
  referrerPhone: string;
  referrerCompany: string;
  companyDomain: string;
  jobTitle: string;
  jobCompany: string;
  jobUrl?: string;
  fitPercent: number;
  strengths: string[];
  gaps: string[];
  matchedBy: "school" | "employer";
  matchedValue: string;
  status: ReferralStatus;
  handoffToken: string;
  summaryToken: string;
  createdAt: number;
  repliedAt?: number;
};

export type PilotLeadRecord = {
  id: string;
  sessionId: string;
  note: string;
  createdAt: number;
};

export type UserFeedbackRecord = {
  id: string;
  sessionId?: string;
  role: "seeker" | "referrer" | "recruiter" | "visitor";
  message: string;
  rating?: number;
  page?: string;
  createdAt: number;
};

export type SeekerStoredProfile = {
  /** Normalized E.164 phone or sessionId linking web profile to text conversations. */
  key: string;
  name?: string;
  schools: string[];
  employers: string[];
  skills: string[];
  cvSummary?: string;
  cvFileName?: string;
  updatedAt: number;
};

export type WaitingSeekerRecord = {
  id: string;
  sessionId: string;
  seekerChatId?: string;
  seekerPhone?: string;
  seekerName: string;
  seekerSchool: string;
  seekerEmployer: string;
  jobTitle: string;
  jobCompany: string;
  jobUrl?: string;
  fitPercent: number;
  strengths: string[];
  gaps: string[];
  createdAt: number;
};

export type ProEntitlementRecord = {
  key: string;
  creditsRemaining: number;
  totalPurchased: number;
  stripeSessionIds: string[];
  updatedAt: number;
};

export type PaidPartnerRecord = {
  id: string;
  companyName: string;
  stripeSessionId: string;
  paidAt: number;
};

export type ConnectorBadgeId =
  "founding_connector" | "first_vouch" | "door_opener" | "recruiter_ally" | "fast_responder";

export type ConnectorBadge = {
  id: ConnectorBadgeId;
  label: string;
  description: string;
};

export type ConnectorLeaderboardEntry = {
  alias: string;
  company: string;
  verificationMethod: VerificationMethod;
  approvals: number;
  flags: number;
  badges: ConnectorBadge[];
};

export type CountryVisitCount = {
  code: string;
  name: string;
  count: number;
};

export type VisitorAnalytics = {
  uniqueVisitors: number;
  totalVisits: number;
  countries: CountryVisitCount[];
  sources: Record<string, number>;
};

export type PitchMetrics = {
  seekersOnboarded: number;
  verifiedReferrers: number;
  activeCompanies: number;
  requestsSent: number;
  responses: {
    yes: number;
    flag: number;
    no: number;
    pending: number;
  };
  yesRatePercent: number | null;
  avgReplyTimeSeconds: number | null;
  medianReplyTimeSeconds: number | null;
  pilotLeads: number;
  feedbackNotes: number;
  proUsers: number;
  paidFoundingPartners: number;
  badgesAwarded: number;
  visitors: VisitorAnalytics;
  byCompanyDomain: Record<
    string,
    {
      company: string;
      verifiedReferrers: number;
      requestsReceived: number;
      yes: number;
      flag: number;
      no: number;
      pending: number;
    }
  >;
};

const VERIFY_TTL_MS = 15 * 60 * 1000;
const FOLLOWUP_STALE_MS = 48 * 60 * 60 * 1000;
const MAX_VISITOR_KEYS = 2000;

const referrers = new Map<string, ReferrerRecord>();
const referralRequests = new Map<string, ReferralRequestRecord>();
const onboardedSeekerIds = new Set<string>();
const pilotLeads: PilotLeadRecord[] = [];
const userFeedbackList: UserFeedbackRecord[] = [];
const seekerProfiles = new Map<string, SeekerStoredProfile>();
const proEntitlements = new Map<string, ProEntitlementRecord>();
const waitingSeekers = new Map<string, WaitingSeekerRecord>();
const paidPartners: PaidPartnerRecord[] = [];
const visitorKeySet = new Set<string>();
const visitorCountryCounts = new Map<string, number>();
const visitorSourceCounts = new Map<string, number>();
let totalSiteVisits = 0;

export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  let digits = trimmed.replace(/[^\d]/g, "");
  // Convert European/international 00-prefix (e.g. 0036705411424) to E.164 (+36705411424)
  if (!trimmed.startsWith("+") && digits.startsWith("00") && digits.length >= 9) {
    digits = digits.slice(2);
  }
  if (digits.length < 7 || digits.length > 15) return "";
  return `+${digits}`;
}

export function extractEmailDomain(email: string): string {
  const parts = email.trim().toLowerCase().split("@");
  return parts.length === 2 ? (parts[1] ?? "") : "";
}

/**
 * Computes a salted one-way SHA-256 hash of a corporate email address so we can
 * deduplicate signups without ever persisting raw work emails.
 */
export async function hashWorkEmail(email: string, saltOverride?: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const salt =
    saltOverride ??
    getServerEnv("VOUCH_TOKEN_SECRET") ??
    getServerEnv("LINQ_WEBHOOK_SECRET") ??
    "vouch-zero-retention-email-v1";
  const bytes = new TextEncoder().encode(`${salt}:${normalized}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `eh_${hex.slice(0, 24)}`;
}

/**
 * Validates and canonicalizes a LinkedIn profile URL (strips tracking query strings).
 */
export function normalizeLinkedInProfileUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) {
    return null;
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  const match = cleanPath.match(/^\/in\/([a-zA-Z0-9%._-]{2,100})$/);
  if (!match || !match[1]) {
    return null;
  }
  return `https://www.linkedin.com/in/${match[1]}`;
}

function slugifyCompany(company: string): string {
  return (
    company
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "company"
  );
}

function splitTags(input: string | string[] | undefined): string[] {
  if (!input) return [];
  const raw = Array.isArray(input) ? input : input.split(",");
  return raw
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 12);
}

function generateNumericCode(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  const num = ((buf[0] ?? 100000) % 900000) + 100000;
  return String(num);
}

function generateSecureToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += (bytes[i] ?? 0).toString(16).padStart(2, "0");
  }
  return hex;
}

export type RegisterReferrerInput = {
  name: string;
  email?: string;
  emailHash?: string;
  linkedinUrl?: string;
  verificationMethod?: VerificationMethod;
  company: string;
  role?: string;
  schools?: string | string[];
  pastEmployers?: string | string[];
  monthlyLimit?: number;
  phone: string;
};

export type RegisterReferrerResult =
  | {
      ok: true;
      referrer: ReferrerRecord;
    }
  | { ok: false; error: string };

export function registerReferrer(
  input: RegisterReferrerInput,
  nowMs: number = Date.now(),
): RegisterReferrerResult {
  const name = input.name.trim();
  const company = input.company.trim();
  const phone = normalizePhone(input.phone);

  if (name.length < 2) {
    return { ok: false, error: "Please enter your name." };
  }
  if (company.length < 2) {
    return { ok: false, error: "Please enter your company name." };
  }
  if (!phone) {
    return {
      ok: false,
      error: "Please enter a valid mobile number with country code (e.g. +14155551234).",
    };
  }

  const schools = splitTags(input.schools);
  const pastEmployers = splitTags(input.pastEmployers);
  const monthlyLimit: 1 | 2 = input.monthlyLimit === 1 ? 1 : 2;

  const method: VerificationMethod =
    input.verificationMethod ??
    (input.linkedinUrl && (!input.email || input.email.trim().length === 0)
      ? "linkedin"
      : "work_email");

  if (method === "linkedin") {
    const normalizedLinkedIn = normalizeLinkedInProfileUrl(input.linkedinUrl ?? "");
    if (!normalizedLinkedIn) {
      return {
        ok: false,
        error:
          "Please enter a valid LinkedIn profile URL (e.g. https://linkedin.com/in/your-name).",
      };
    }

    const companyDomain = `linkedin:${slugifyCompany(company)}`;
    let existing: ReferrerRecord | undefined;
    for (const r of referrers.values()) {
      if (
        r.linkedinUrl === normalizedLinkedIn ||
        (r.phone === phone && r.company.trim().toLowerCase() === company.toLowerCase())
      ) {
        existing = r;
        break;
      }
    }

    const record: ReferrerRecord = {
      id: existing?.id ?? crypto.randomUUID(),
      name,
      linkedinUrl: normalizedLinkedIn,
      verificationMethod: "linkedin",
      company,
      companyDomain,
      schools,
      pastEmployers,
      phone,
      monthlyLimit,
      requestsThisMonth: existing?.requestsThisMonth ?? 0,
      // LinkedIn sign-ups require review before going live on /companies or receiving referral handoffs
      verified: existing?.verified ?? false,
      optedOut: false,
      verifyCode: "",
      verifyExpiresAt: nowMs,
      createdAt: existing?.createdAt ?? nowMs,
      ...(existing?.verifiedAt ? { verifiedAt: existing.verifiedAt } : {}),
    };
    if (input.role && input.role.trim().length > 0) {
      record.role = input.role.trim();
    }

    referrers.set(record.id, record);
    return { ok: true, referrer: record };
  }

  const email = (input.email ?? "").trim().toLowerCase();
  if (!isWorkEmail(email)) {
    return {
      ok: false,
      error: "Please use your company work email, not a personal email like Gmail.",
    };
  }

  const companyDomain = extractEmailDomain(email);
  const verifyCode = generateNumericCode();

  // Reuse existing record for the same work email hash (or transient email) so retries don't duplicate
  let existing: ReferrerRecord | undefined;
  for (const r of referrers.values()) {
    if (
      (input.emailHash && r.emailHash === input.emailHash) ||
      (r.email && r.email === email) ||
      (r.phone === phone && r.companyDomain === companyDomain)
    ) {
      existing = r;
      break;
    }
  }

  const record: ReferrerRecord = {
    id: existing?.id ?? crypto.randomUUID(),
    name,
    verificationMethod: "work_email",
    company,
    companyDomain,
    schools,
    pastEmployers,
    phone,
    monthlyLimit,
    requestsThisMonth: existing?.requestsThisMonth ?? 0,
    verified: false,
    optedOut: false,
    verifyCode,
    verifyExpiresAt: nowMs + VERIFY_TTL_MS,
    createdAt: existing?.createdAt ?? nowMs,
  };
  if (input.emailHash) {
    record.emailHash = input.emailHash;
  } else {
    // Only kept transiently in memory when registerReferrer is called synchronously without a precomputed hash;
    // always deleted immediately upon verification and stripped before persistence.
    record.email = email;
  }
  if (input.role && input.role.trim().length > 0) {
    record.role = input.role.trim();
  }

  referrers.set(record.id, record);
  return { ok: true, referrer: record };
}

export function verifyReferrerWorkEmail(
  referrerId: string,
  code: string,
  nowMs: number = Date.now(),
): { ok: true; referrer: ReferrerRecord } | { ok: false; error: string } {
  const ref = referrers.get(referrerId.trim());
  if (!ref) {
    return { ok: false, error: "Referrer registration not found." };
  }
  if (ref.verified) {
    delete ref.email;
    return { ok: true, referrer: ref };
  }
  if (nowMs > ref.verifyExpiresAt) {
    return {
      ok: false,
      error: "Verification code expired. Please submit the form again for a fresh code.",
    };
  }
  if (ref.verifyCode !== code.trim()) {
    return { ok: false, error: "Incorrect verification code." };
  }
  ref.verified = true;
  ref.verifiedAt = nowMs;
  // Zero-retention privacy guarantee: permanently scrub plaintext work email & OTP once verified
  delete ref.email;
  ref.verifyCode = "";
  delete ref.verifyCodeHash;
  return { ok: true, referrer: ref };
}

/**
 * Approves a pending_review LinkedIn referrer after manual review (never auto-approved on signup).
 */
export function approvePendingReferrer(
  referrerId: string,
  nowMs: number = Date.now(),
): ReferrerRecord | null {
  const ref = referrers.get(referrerId.trim());
  if (!ref) return null;
  ref.verified = true;
  ref.verifiedAt = nowMs;
  ref.verifyCode = "";
  delete ref.verifyCodeHash;
  delete ref.email;
  return ref;
}

export function listPendingReferrers(): {
  id: string;
  name: string;
  company: string;
  verificationMethod: VerificationMethod;
  linkedinUrl?: string;
  role?: string;
  schools: string[];
  pastEmployers: string[];
  monthlyLimit: 1 | 2;
  createdAt: string;
}[] {
  const pending: {
    id: string;
    name: string;
    company: string;
    verificationMethod: VerificationMethod;
    linkedinUrl?: string;
    role?: string;
    schools: string[];
    pastEmployers: string[];
    monthlyLimit: 1 | 2;
    createdAt: string;
  }[] = [];
  for (const ref of referrers.values()) {
    if (!ref.verified && !ref.optedOut) {
      pending.push({
        id: ref.id,
        name: ref.name,
        company: ref.company,
        verificationMethod: ref.verificationMethod,
        ...(ref.linkedinUrl ? { linkedinUrl: ref.linkedinUrl } : {}),
        ...(ref.role ? { role: ref.role } : {}),
        schools: ref.schools,
        pastEmployers: ref.pastEmployers,
        monthlyLimit: ref.monthlyLimit,
        createdAt: new Date(ref.createdAt).toISOString(),
      });
    }
  }
  return pending.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function deleteReferrerById(referrerId: string): boolean {
  return referrers.delete(referrerId.trim());
}

/**
 * Test-only helper to read the pending 6-digit OTP in Vitest without ever exposing it in HTTP responses.
 */
export function getPendingVerificationCodeForTests(referrerId: string): string | undefined {
  return referrers.get(referrerId.trim())?.verifyCode || undefined;
}

/**
 * Finds the best verified referrer at `companyName` matching either shared school or shared past employer,
 * respecting each referrer's monthly limit and opt-out state.
 */
export function findVerifiedReferrerMatch(params: {
  companyName: string;
  companyDomainHint?: string;
  seekerSchool: string;
  seekerEmployer: string;
  extraSchools?: string[];
  extraEmployers?: string[];
  excludeReferrerIds?: string[];
}): {
  referrer: ReferrerRecord;
  matchedBy: "school" | "employer";
  matchedValue: string;
} | null {
  const targetCompany = params.companyName.trim().toLowerCase();
  const targetDomain = params.companyDomainHint?.trim().toLowerCase() ?? "";
  const schoolNorms = new Set(
    [params.seekerSchool, ...(params.extraSchools ?? [])]
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  const employerNorms = new Set(
    [params.seekerEmployer, ...(params.extraEmployers ?? [])]
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
  const excluded = new Set(params.excludeReferrerIds ?? []);

  for (const ref of referrers.values()) {
    if (!ref.verified || ref.optedOut) continue;
    if (excluded.has(ref.id)) continue;
    if (ref.requestsThisMonth >= ref.monthlyLimit) continue;

    const refCompany = ref.company.trim().toLowerCase();
    const companyMatches =
      refCompany === targetCompany ||
      refCompany.includes(targetCompany) ||
      targetCompany.includes(refCompany) ||
      (targetDomain.length > 0 &&
        !ref.companyDomain.startsWith("linkedin:") &&
        (targetDomain === ref.companyDomain || targetDomain.endsWith(`.${ref.companyDomain}`)));

    if (!companyMatches) continue;

    const schoolHit = ref.schools.find((s) => schoolNorms.has(s.trim().toLowerCase()));
    if (schoolHit) {
      return { referrer: ref, matchedBy: "school", matchedValue: schoolHit };
    }

    const empHit = ref.pastEmployers.find((e) => employerNorms.has(e.trim().toLowerCase()));
    if (empHit) {
      return { referrer: ref, matchedBy: "employer", matchedValue: empHit };
    }
  }

  return null;
}

export function getVerifiedReferrerByPhone(rawPhone: string): ReferrerRecord | undefined {
  const normalized = normalizePhone(rawPhone);
  if (!normalized) return undefined;
  for (const ref of referrers.values()) {
    if (ref.verified && !ref.optedOut && ref.phone === normalized) {
      return ref;
    }
  }
  return undefined;
}

export function getReferrerByPhoneAnyStatus(rawPhone: string): ReferrerRecord | undefined {
  const normalized = normalizePhone(rawPhone);
  if (!normalized) return undefined;
  let fallback: ReferrerRecord | undefined;
  for (const ref of referrers.values()) {
    if (ref.phone === normalized) {
      if (ref.verified && !ref.optedOut) return ref;
      fallback = ref;
    }
  }
  return fallback;
}

export function getStalePendingReferrals(nowMs: number = Date.now()): ReferralRequestRecord[] {
  const stale: ReferralRequestRecord[] = [];
  for (const req of referralRequests.values()) {
    if (req.status === "pending" && nowMs - req.createdAt >= FOLLOWUP_STALE_MS) {
      stale.push(req);
    }
  }
  return stale;
}

export function markReferrerOptedOutByPhone(rawPhone: string): boolean {
  const ref = getVerifiedReferrerByPhone(rawPhone);
  if (!ref) return false;
  ref.optedOut = true;
  return true;
}

export function markReferrerOptedInByPhone(rawPhone: string): boolean {
  const normalized = normalizePhone(rawPhone);
  if (!normalized) return false;
  let updated = false;
  for (const ref of referrers.values()) {
    if (ref.phone === normalized && ref.optedOut) {
      ref.optedOut = false;
      updated = true;
    }
  }
  return updated;
}

const MAX_WAITING_SEEKERS = 50;

export function recordWaitingSeeker(params: {
  sessionId: string;
  seekerChatId?: string;
  seekerPhone?: string;
  seekerName: string;
  seekerSchool: string;
  seekerEmployer: string;
  jobTitle: string;
  jobCompany: string;
  jobUrl?: string;
  fitPercent: number;
  strengths: string[];
  gaps: string[];
  nowMs?: number;
}): WaitingSeekerRecord {
  const key = `${params.sessionId}:${params.jobCompany.trim().toLowerCase()}`;
  const existing = waitingSeekers.get(key);
  const rec: WaitingSeekerRecord = {
    id: existing?.id ?? crypto.randomUUID(),
    sessionId: params.sessionId,
    ...(params.seekerChatId ? { seekerChatId: params.seekerChatId } : {}),
    ...(params.seekerPhone ? { seekerPhone: params.seekerPhone } : {}),
    seekerName: params.seekerName,
    seekerSchool: params.seekerSchool,
    seekerEmployer: params.seekerEmployer,
    jobTitle: params.jobTitle,
    jobCompany: params.jobCompany,
    ...(params.jobUrl ? { jobUrl: params.jobUrl } : {}),
    fitPercent: params.fitPercent,
    strengths: params.strengths.slice(0, 3),
    gaps: params.gaps.slice(0, 2),
    createdAt: params.nowMs ?? Date.now(),
  };
  if (waitingSeekers.size >= MAX_WAITING_SEEKERS && !waitingSeekers.has(key)) {
    const oldest = waitingSeekers.keys().next().value;
    if (oldest) waitingSeekers.delete(oldest);
  }
  waitingSeekers.set(key, rec);
  return rec;
}

export function findWaitingSeekersForCompany(companyName: string): WaitingSeekerRecord[] {
  const target = companyName.trim().toLowerCase();
  if (!target) return [];
  const matches: WaitingSeekerRecord[] = [];
  for (const w of waitingSeekers.values()) {
    const co = w.jobCompany.trim().toLowerCase();
    if (co === target || co.includes(target) || target.includes(co)) {
      matches.push(w);
    }
  }
  return matches.sort((a, b) => b.createdAt - a.createdAt);
}

export function removeWaitingSeekerById(id: string): boolean {
  for (const [k, v] of waitingSeekers.entries()) {
    if (v.id === id) {
      waitingSeekers.delete(k);
      return true;
    }
  }
  return false;
}

export function deleteWaitingSeekersBySessionOrPhone(sessionId: string, rawPhone?: string): void {
  const normPhone = rawPhone ? normalizePhone(rawPhone) : "";
  for (const [k, v] of waitingSeekers.entries()) {
    if (
      v.sessionId === sessionId ||
      (normPhone && v.seekerPhone && normalizePhone(v.seekerPhone) === normPhone)
    ) {
      waitingSeekers.delete(k);
    }
  }
}

/**
 * Permanently erases all referrer registrations (and cancels pending requests)
 * associated with a phone number when a user texts DELETE.
 */
export function deleteReferrerByPhone(rawPhone: string): boolean {
  const normalized = normalizePhone(rawPhone);
  if (!normalized) return false;
  let removed = false;
  const removedIds = new Set<string>();
  for (const [id, ref] of referrers.entries()) {
    if (ref.phone === normalized) {
      referrers.delete(id);
      removedIds.add(id);
      removed = true;
    }
  }
  if (removedIds.size > 0) {
    for (const [reqId, req] of referralRequests.entries()) {
      if (removedIds.has(req.referrerId) && req.status === "pending") {
        referralRequests.delete(reqId);
      }
    }
  }
  return removed;
}

export function createReferralRequest(params: {
  seekerSessionId: string;
  seekerChatId?: string;
  seekerPhone?: string;
  seekerName: string;
  seekerSchool: string;
  seekerEmployer: string;
  referrer: ReferrerRecord;
  jobTitle: string;
  jobCompany: string;
  jobUrl?: string;
  fitPercent: number;
  strengths: string[];
  gaps: string[];
  matchedBy: "school" | "employer";
  matchedValue: string;
  nowMs?: number;
}): ReferralRequestRecord {
  const now = params.nowMs ?? Date.now();
  const record: ReferralRequestRecord = {
    id: crypto.randomUUID(),
    seekerSessionId: params.seekerSessionId,
    seekerName: params.seekerName,
    seekerSchool: params.seekerSchool,
    seekerEmployer: params.seekerEmployer,
    referrerId: params.referrer.id,
    referrerPhone: params.referrer.phone,
    referrerCompany: params.referrer.company,
    companyDomain: params.referrer.companyDomain,
    jobTitle: params.jobTitle,
    jobCompany: params.jobCompany,
    fitPercent: params.fitPercent,
    strengths: params.strengths,
    gaps: params.gaps,
    matchedBy: params.matchedBy,
    matchedValue: params.matchedValue,
    status: "pending",
    handoffToken: generateSecureToken(),
    summaryToken: generateSecureToken(),
    createdAt: now,
  };
  if (params.seekerChatId) record.seekerChatId = params.seekerChatId;
  if (params.seekerPhone) record.seekerPhone = params.seekerPhone;
  if (params.jobUrl) record.jobUrl = params.jobUrl;

  params.referrer.requestsThisMonth += 1;
  referralRequests.set(record.id, record);
  return record;
}

export function findPendingReferralForReferrerPhone(
  rawPhone: string,
): ReferralRequestRecord | undefined {
  const normalized = normalizePhone(rawPhone);
  if (!normalized) return undefined;
  let latest: ReferralRequestRecord | undefined;
  for (const req of referralRequests.values()) {
    if (req.status === "pending" && req.referrerPhone === normalized) {
      if (!latest || req.createdAt > latest.createdAt) {
        latest = req;
      }
    }
  }
  return latest;
}

export function resolveReferralRequest(
  requestId: string,
  decision: "YES" | "FLAG" | "NO",
  nowMs: number = Date.now(),
): ReferralRequestRecord | null {
  const req = referralRequests.get(requestId);
  if (!req || req.status !== "pending") return null;
  req.status = decision === "YES" ? "approved" : decision === "FLAG" ? "flagged" : "declined";
  req.repliedAt = nowMs;
  return req;
}

/**
 * Consent-gated candidate handoff lookup: ONLY returns seeker details after explicit YES.
 */
const HANDOFF_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function getConsentHandoffByToken(
  token: string,
  nowMs: number = Date.now(),
): {
  seekerName: string;
  seekerSchool: string;
  seekerEmployer: string;
  seekerPhone?: string;
  jobTitle: string;
  jobCompany: string;
  jobUrl?: string;
  fitPercent: number;
  strengths: string[];
  expiresAt: string;
} | null {
  const clean = token.trim();
  if (!clean) return null;
  for (const req of referralRequests.values()) {
    if (req.handoffToken === clean && req.status === "approved") {
      const issuedAt = req.repliedAt ?? req.createdAt;
      if (nowMs - issuedAt > HANDOFF_TTL_MS) {
        return null;
      }
      const data: {
        seekerName: string;
        seekerSchool: string;
        seekerEmployer: string;
        seekerPhone?: string;
        jobTitle: string;
        jobCompany: string;
        jobUrl?: string;
        fitPercent: number;
        strengths: string[];
        expiresAt: string;
      } = {
        seekerName: req.seekerName,
        seekerSchool: req.seekerSchool,
        seekerEmployer: req.seekerEmployer,
        jobTitle: req.jobTitle,
        jobCompany: req.jobCompany,
        fitPercent: req.fitPercent,
        strengths: req.strengths,
        expiresAt: new Date(issuedAt + HANDOFF_TTL_MS).toISOString(),
      };
      if (req.seekerPhone) data.seekerPhone = req.seekerPhone;
      if (req.jobUrl) data.jobUrl = req.jobUrl;
      return data;
    }
  }
  return null;
}

/**
 * Contact-free recruiter summary lookup (FLAG): NEVER includes seeker name, phone, email, or CV.
 */
export function getRecruiterSummaryByToken(token: string): {
  jobTitle: string;
  jobCompany: string;
  fitPercent: number;
  sharedBackground: string;
  previousEmployer: string;
  strengths: string[];
  gaps: string[];
  contactPrivate: true;
} | null {
  const clean = token.trim();
  if (!clean) return null;
  for (const req of referralRequests.values()) {
    if (req.summaryToken === clean && req.status === "flagged") {
      return {
        jobTitle: req.jobTitle,
        jobCompany: req.jobCompany,
        fitPercent: req.fitPercent,
        sharedBackground:
          req.matchedBy === "school"
            ? `${req.matchedValue} alumni`
            : `Former ${req.matchedValue} colleague`,
        previousEmployer: req.seekerEmployer,
        strengths: req.strengths,
        gaps: req.gaps,
        contactPrivate: true,
      };
    }
  }
  return null;
}

export function getVerifiedConnectorCompanies(): (ConnectorCompany & {
  companyDomain: string;
  verified: true;
})[] {
  const byCompany = new Map<
    string,
    {
      name: string;
      companyDomain: string;
      roles: Set<string>;
      schools: Set<string>;
      count: number;
    }
  >();

  for (const ref of referrers.values()) {
    if (!ref.verified || ref.optedOut) continue;
    const key = ref.company.trim().toLowerCase();
    const existing = byCompany.get(key);
    const entry = existing ?? {
      name: ref.company,
      companyDomain: ref.companyDomain,
      roles: new Set<string>(),
      schools: new Set<string>(),
      count: 0,
    };
    // Prefer a real corporate domain over a linkedin: slug if both exist for the same company
    if (entry.companyDomain.startsWith("linkedin:") && !ref.companyDomain.startsWith("linkedin:")) {
      entry.companyDomain = ref.companyDomain;
    }
    entry.count += 1;
    if (ref.role) entry.roles.add(ref.role);
    for (const s of ref.schools) entry.schools.add(s);
    byCompany.set(key, entry);
  }

  const list: (ConnectorCompany & { companyDomain: string; verified: true })[] = [];
  for (const entry of byCompany.values()) {
    const known = findRealCompany(entry.name);
    const isLinkedInOnly = entry.companyDomain.startsWith("linkedin:");
    list.push({
      name: known?.name ?? entry.name,
      companyDomain: entry.companyDomain,
      industry: known?.industry ?? "Verified employer",
      city: known?.city ?? (isLinkedInOnly ? "LinkedIn verified" : "Verified company"),
      verifiedReferrers: entry.count,
      sharedSchools: Array.from(entry.schools).slice(0, 6),
      status: "active",
      verified: true,
    });
  }
  return list;
}

export function recordSeekerOnboarded(sessionId: string): void {
  onboardedSeekerIds.add(sessionId);
}

export function recordPilotLead(sessionId: string, note: string): PilotLeadRecord {
  const lead: PilotLeadRecord = {
    id: crypto.randomUUID(),
    sessionId,
    note: note.trim().slice(0, 300),
    createdAt: Date.now(),
  };
  pilotLeads.push(lead);
  return lead;
}

export function recordUserFeedback(params: {
  message: string;
  role?: "seeker" | "referrer" | "recruiter" | "visitor";
  sessionId?: string;
  rating?: number;
  page?: string;
}): UserFeedbackRecord {
  const record: UserFeedbackRecord = {
    id: crypto.randomUUID(),
    role: params.role ?? "visitor",
    message: params.message.trim().slice(0, 1000),
    createdAt: Date.now(),
  };
  if (params.sessionId) record.sessionId = params.sessionId;
  if (typeof params.rating === "number" && params.rating >= 1 && params.rating <= 5) {
    record.rating = Math.round(params.rating);
  }
  if (params.page) record.page = params.page.trim().slice(0, 120);
  userFeedbackList.push(record);
  return record;
}

export function getUserFeedbackList(limit = 20): UserFeedbackRecord[] {
  return userFeedbackList.slice(-Math.max(1, Math.min(limit, 50))).reverse();
}

/**
 * Privacy-safe aggregate pitch metrics (zero seeker or referrer PII).
 */
export function getPitchMetrics(): PitchMetrics {
  let verifiedCount = 0;
  const byCompanyDomain: PitchMetrics["byCompanyDomain"] = {};

  for (const ref of referrers.values()) {
    if (!ref.verified || ref.optedOut) continue;
    verifiedCount += 1;
    const existing = byCompanyDomain[ref.companyDomain] ?? {
      company: ref.company,
      verifiedReferrers: 0,
      requestsReceived: 0,
      yes: 0,
      flag: 0,
      no: 0,
      pending: 0,
    };
    existing.verifiedReferrers += 1;
    byCompanyDomain[ref.companyDomain] = existing;
  }

  let yes = 0;
  let flag = 0;
  let no = 0;
  let pending = 0;
  const replyDurationsSec: number[] = [];

  for (const req of referralRequests.values()) {
    if (req.status === "approved") yes += 1;
    else if (req.status === "flagged") flag += 1;
    else if (req.status === "declined") no += 1;
    else pending += 1;

    if (req.repliedAt !== undefined && req.repliedAt >= req.createdAt) {
      replyDurationsSec.push(Math.round((req.repliedAt - req.createdAt) / 1000));
    }

    const companyBucket = byCompanyDomain[req.companyDomain] ?? {
      company: req.referrerCompany,
      verifiedReferrers: 0,
      requestsReceived: 0,
      yes: 0,
      flag: 0,
      no: 0,
      pending: 0,
    };
    companyBucket.requestsReceived += 1;
    if (req.status === "approved") companyBucket.yes += 1;
    else if (req.status === "flagged") companyBucket.flag += 1;
    else if (req.status === "declined") companyBucket.no += 1;
    else companyBucket.pending += 1;
    byCompanyDomain[req.companyDomain] = companyBucket;
  }

  const responded = yes + flag + no;
  const yesRatePercent = responded > 0 ? Math.round((yes / responded) * 100) : null;

  let avgReplyTimeSeconds: number | null = null;
  let medianReplyTimeSeconds: number | null = null;
  if (replyDurationsSec.length > 0) {
    const sum = replyDurationsSec.reduce((a, b) => a + b, 0);
    avgReplyTimeSeconds = Math.round(sum / replyDurationsSec.length);
    const sorted = [...replyDurationsSec].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    medianReplyTimeSeconds =
      sorted.length % 2 === 1
        ? (sorted[mid] ?? null)
        : Math.round(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2);
  }

  const leaderboard = getConnectorLeaderboard(100);
  const badgesAwarded = leaderboard.reduce((acc, entry) => acc + entry.badges.length, 0);

  return {
    seekersOnboarded: onboardedSeekerIds.size,
    verifiedReferrers: verifiedCount,
    activeCompanies: Object.values(byCompanyDomain).filter((c) => c.verifiedReferrers > 0).length,
    requestsSent: referralRequests.size,
    responses: { yes, flag, no, pending },
    yesRatePercent,
    avgReplyTimeSeconds,
    medianReplyTimeSeconds,
    pilotLeads: pilotLeads.length,
    feedbackNotes: userFeedbackList.length,
    proUsers: proEntitlements.size,
    paidFoundingPartners: paidPartners.length,
    badgesAwarded,
    visitors: getVisitorAnalytics(),
    byCompanyDomain,
  };
}

const COUNTRY_FALLBACK_NAMES: Record<string, string> = {
  PK: "Pakistan",
  HU: "Hungary",
  GB: "United Kingdom",
  US: "United States",
  DE: "Germany",
  NL: "Netherlands",
  AE: "United Arab Emirates",
  CA: "Canada",
  IN: "India",
  FR: "France",
  ES: "Spain",
  IT: "Italy",
  PL: "Poland",
  AU: "Australia",
  SG: "Singapore",
  IE: "Ireland",
  SE: "Sweden",
  CH: "Switzerland",
  AT: "Austria",
  TR: "Turkey",
};

export function resolveCountryName(code: string): string {
  const upper = code.trim().toUpperCase();
  const known = COUNTRY_FALLBACK_NAMES[upper];
  if (known) return known;
  try {
    const formatter = new Intl.DisplayNames(["en"], { type: "region" });
    return formatter.of(upper) ?? upper;
  } catch {
    return upper;
  }
}

export function normalizeCountryCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const code = raw.trim().toUpperCase();
  // Exclude unknown ("XX") and Tor ("T1") Cloudflare pseudo-codes
  if (!/^[A-Z]{2}$/.test(code) || code === "XX" || code === "T1") {
    return null;
  }
  return code;
}

function normalizeVisitSource(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 32);
  return clean.length >= 2 ? clean : null;
}

/**
 * Records a privacy-safe site visit (deduplicated by hashed visitor key) and increments
 * the visitor's country counter from Cloudflare's cf-ipcountry header (plus optional ?ref= source tag).
 */
export function recordSiteVisit(params: {
  visitorKey: string;
  countryCode?: string | null;
  source?: string | null;
}): {
  counted: boolean;
  analytics: VisitorAnalytics;
} {
  const key = params.visitorKey.trim().slice(0, 80);
  if (!key) {
    return { counted: false, analytics: getVisitorAnalytics() };
  }

  const alreadyCounted = visitorKeySet.has(key);
  totalSiteVisits += 1;

  const explicitSource = normalizeVisitSource(params.source);

  if (alreadyCounted) {
    // Still attribute returning visits that arrive via an explicit ?ref= / ?utm_source= link
    if (explicitSource && explicitSource !== "direct") {
      visitorSourceCounts.set(explicitSource, (visitorSourceCounts.get(explicitSource) ?? 0) + 1);
      return { counted: true, analytics: getVisitorAnalytics() };
    }
    return { counted: false, analytics: getVisitorAnalytics() };
  }

  if (visitorKeySet.size >= MAX_VISITOR_KEYS) {
    const oldest = visitorKeySet.values().next().value;
    if (oldest) visitorKeySet.delete(oldest);
  }
  visitorKeySet.add(key);

  const country = normalizeCountryCode(params.countryCode);
  if (country) {
    visitorCountryCounts.set(country, (visitorCountryCounts.get(country) ?? 0) + 1);
  }

  const source = explicitSource ?? "direct";
  visitorSourceCounts.set(source, (visitorSourceCounts.get(source) ?? 0) + 1);

  return { counted: true, analytics: getVisitorAnalytics() };
}

export function getVisitorAnalytics(): VisitorAnalytics {
  const countries: CountryVisitCount[] = Array.from(visitorCountryCounts.entries())
    .map(([code, count]) => ({
      code,
      name: resolveCountryName(code),
      count,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const sources: Record<string, number> = {};
  for (const [src, count] of visitorSourceCounts.entries()) {
    sources[src] = count;
  }

  return {
    uniqueVisitors: visitorKeySet.size,
    totalVisits: Math.max(totalSiteVisits, visitorKeySet.size),
    countries,
    sources,
  };
}

/* ---------- v0.5 Seeker Profiles, Pro Fit Pack Entitlements, Paid Partners & Connector Badges ---------- */

function normalizeProfileKey(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  // Normalize phone-like keys to E.164 so web /profile & Linq texts share the same key
  if (/^[+\d][\d\s()-]{6,20}$/.test(trimmed)) {
    const phone = normalizePhone(trimmed);
    if (phone) return phone;
  }
  return trimmed.toLowerCase().slice(0, 120);
}

function mergeUniqueTags(existing: string[], incoming: string[], max = 20): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of [...existing, ...incoming]) {
    const clean = item.trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

export function upsertSeekerProfile(params: {
  key: string;
  name?: string;
  schools?: string | string[];
  employers?: string | string[];
  skills?: string | string[];
  cvSummary?: string;
  cvFileName?: string;
  replace?: boolean;
}): SeekerStoredProfile | null {
  const key = normalizeProfileKey(params.key);
  if (!key) return null;
  const prev = seekerProfiles.get(key);
  const nextSchools = splitTags(params.schools);
  const nextEmployers = splitTags(params.employers);
  const nextSkills = splitTags(params.skills);

  const record: SeekerStoredProfile = {
    key,
    schools: params.replace ? nextSchools : mergeUniqueTags(prev?.schools ?? [], nextSchools, 12),
    employers: params.replace
      ? nextEmployers
      : mergeUniqueTags(prev?.employers ?? [], nextEmployers, 12),
    skills: params.replace ? nextSkills : mergeUniqueTags(prev?.skills ?? [], nextSkills, 20),
    updatedAt: Date.now(),
  };

  const name = params.name?.trim() || prev?.name;
  if (name) record.name = name;

  const cvSummary =
    params.cvSummary !== undefined ? params.cvSummary.trim().slice(0, 4000) : prev?.cvSummary;
  if (cvSummary) record.cvSummary = cvSummary;

  const cvFileName =
    params.cvFileName !== undefined ? params.cvFileName.trim().slice(0, 160) : prev?.cvFileName;
  if (cvFileName) record.cvFileName = cvFileName;

  seekerProfiles.set(key, record);
  return record;
}

export function getSeekerProfile(rawKey: string | undefined): SeekerStoredProfile | undefined {
  if (!rawKey) return undefined;
  const key = normalizeProfileKey(rawKey);
  if (!key) return undefined;
  return seekerProfiles.get(key);
}

export function deleteSeekerProfile(rawKey: string | undefined): boolean {
  if (!rawKey) return false;
  const key = normalizeProfileKey(rawKey);
  if (!key) return false;
  const deletedProfile = seekerProfiles.delete(key);
  const deletedPro = proEntitlements.delete(key);
  return deletedProfile || deletedPro;
}

export function grantProFitCredits(params: {
  key: string;
  credits?: number;
  stripeSessionId?: string;
  nowMs?: number;
}): { granted: boolean; record: ProEntitlementRecord } | null {
  const key = normalizeProfileKey(params.key);
  if (!key) return null;
  const credits = Math.max(1, Math.min(params.credits ?? 5, 50));
  const now = params.nowMs ?? Date.now();
  const existing = proEntitlements.get(key);

  if (
    existing &&
    params.stripeSessionId &&
    existing.stripeSessionIds.includes(params.stripeSessionId)
  ) {
    return { granted: false, record: existing };
  }

  const record: ProEntitlementRecord = {
    key,
    creditsRemaining: (existing?.creditsRemaining ?? 0) + credits,
    totalPurchased: (existing?.totalPurchased ?? 0) + credits,
    stripeSessionIds: params.stripeSessionId
      ? [...(existing?.stripeSessionIds ?? []), params.stripeSessionId]
      : [...(existing?.stripeSessionIds ?? [])],
    updatedAt: now,
  };
  proEntitlements.set(key, record);
  return { granted: true, record };
}

export function getProEntitlement(rawKey: string | undefined): {
  active: boolean;
  creditsRemaining: number;
  totalPurchased: number;
} {
  if (!rawKey) return { active: false, creditsRemaining: 0, totalPurchased: 0 };
  const key = normalizeProfileKey(rawKey);
  const rec = key ? proEntitlements.get(key) : undefined;
  if (!rec) return { active: false, creditsRemaining: 0, totalPurchased: 0 };
  return {
    active: rec.creditsRemaining > 0,
    creditsRemaining: rec.creditsRemaining,
    totalPurchased: rec.totalPurchased,
  };
}

export function consumeProFitCredit(rawKey: string | undefined): {
  consumed: boolean;
  creditsRemaining: number;
} {
  if (!rawKey) return { consumed: false, creditsRemaining: 0 };
  const key = normalizeProfileKey(rawKey);
  const rec = key ? proEntitlements.get(key) : undefined;
  if (!rec || rec.creditsRemaining <= 0) {
    return { consumed: false, creditsRemaining: 0 };
  }
  rec.creditsRemaining -= 1;
  rec.updatedAt = Date.now();
  return { consumed: true, creditsRemaining: rec.creditsRemaining };
}

export function recordPaidFoundingPartner(params: {
  companyName: string;
  stripeSessionId: string;
  nowMs?: number;
}): { recorded: boolean; partner: PaidPartnerRecord } {
  const existing = paidPartners.find((p) => p.stripeSessionId === params.stripeSessionId);
  if (existing) return { recorded: false, partner: existing };
  const partner: PaidPartnerRecord = {
    id: crypto.randomUUID(),
    companyName: params.companyName.trim().slice(0, 120) || "Founding Partner",
    stripeSessionId: params.stripeSessionId,
    paidAt: params.nowMs ?? Date.now(),
  };
  paidPartners.push(partner);
  return { recorded: true, partner };
}

export function getPaidFoundingPartners(): PaidPartnerRecord[] {
  return [...paidPartners];
}

const BADGE_META: Record<ConnectorBadgeId, { label: string; description: string }> = {
  founding_connector: {
    label: "Founding Connector",
    description: "Verified early insider helping open doors during launch",
  },
  first_vouch: {
    label: "First Vouch",
    description: "Agreed to refer at least 1 matched candidate",
  },
  door_opener: {
    label: "Door Opener",
    description: "Agreed to refer 3 or more matched candidates",
  },
  recruiter_ally: {
    label: "Recruiter Ally",
    description: "Flagged a strong candidate to their recruiting team",
  },
  fast_responder: {
    label: "Fast Responder",
    description: "Typically replies to referral requests within 6 hours",
  },
};

/**
 * Privacy-safe Connector Badges & Leaderboard (zero names, emails, phones, or LinkedIn URLs).
 */
export function getConnectorLeaderboard(limit = 10): ConnectorLeaderboardEntry[] {
  const entries: ConnectorLeaderboardEntry[] = [];
  for (const ref of referrers.values()) {
    if (!ref.verified || ref.optedOut) continue;

    let approvals = 0;
    let flags = 0;
    const replyTimesSec: number[] = [];
    for (const req of referralRequests.values()) {
      if (req.referrerId !== ref.id) continue;
      if (req.status === "approved") approvals += 1;
      if (req.status === "flagged") flags += 1;
      if (req.repliedAt !== undefined && req.repliedAt >= req.createdAt) {
        replyTimesSec.push((req.repliedAt - req.createdAt) / 1000);
      }
    }

    const badgeIds: ConnectorBadgeId[] = ["founding_connector"];
    if (approvals >= 1) badgeIds.push("first_vouch");
    if (approvals >= 3) badgeIds.push("door_opener");
    if (flags >= 1) badgeIds.push("recruiter_ally");
    if (replyTimesSec.length > 0) {
      const avgSec = replyTimesSec.reduce((a, b) => a + b, 0) / replyTimesSec.length;
      if (avgSec <= 6 * 3600) badgeIds.push("fast_responder");
    }

    entries.push({
      alias: `Verified ${ref.company} Insider`,
      company: ref.company,
      verificationMethod: ref.verificationMethod,
      approvals,
      flags,
      badges: badgeIds.map((id) => ({ id, ...BADGE_META[id] })),
    });
  }

  entries.sort((a, b) => {
    const scoreA = a.approvals * 3 + a.flags * 2 + a.badges.length;
    const scoreB = b.approvals * 3 + b.flags * 2 + b.badges.length;
    return scoreB - scoreA;
  });

  return entries.slice(0, Math.max(1, Math.min(limit, 50)));
}

export function resetStoreForTests(): void {
  referrers.clear();
  referralRequests.clear();
  onboardedSeekerIds.clear();
  pilotLeads.length = 0;
  userFeedbackList.length = 0;
  seekerProfiles.clear();
  proEntitlements.clear();
  waitingSeekers.clear();
  paidPartners.length = 0;
  visitorKeySet.clear();
  visitorCountryCounts.clear();
  visitorSourceCounts.clear();
  totalSiteVisits = 0;
}

/* ---------- Stateless signed verification tokens + durable snapshot persistence ---------- */

const STORE_SNAPSHOT_KEY = "vouch:store:v1";

type PersistedVisitorData = {
  visitorKeys: string[];
  totalVisits: number;
  countryCounts: Record<string, number>;
  sourceCounts?: Record<string, number>;
};

type StoreSnapshot = {
  referrers: ReferrerRecord[];
  referralRequests: ReferralRequestRecord[];
  onboardedSeekerIds: string[];
  pilotLeads: PilotLeadRecord[];
  userFeedbackList?: UserFeedbackRecord[];
  seekerProfiles?: SeekerStoredProfile[];
  proEntitlements?: ProEntitlementRecord[];
  waitingSeekers?: WaitingSeekerRecord[];
  paidPartners?: PaidPartnerRecord[];
  visitors?: PersistedVisitorData;
};

function stripEmailForStorage(ref: ReferrerRecord): ReferrerRecord {
  const clone: ReferrerRecord = { ...ref };
  delete clone.email;
  return clone;
}

const LEAKED_TEST_REFERRER_PHONES = new Set([
  "+36301234567",
  "+36301112222",
  "+36301112223",
  "+36309998888",
  "+36309990000",
  "+447700900123",
  "+36301119999",
  "+36305550199",
]);

const LEAKED_TEST_SEEKER_PHONES = new Set(["+923001112222", "+36201112222"]);

const LEAKED_TEST_SESSION_IDS = new Set([
  "s-stale",
  "emp-1",
  "fb-user",
  "dual-identity",
  "dual-url",
  "li-seeker",
  "clean-title",
]);

const LEAKED_TEST_FEEDBACK_MESSAGES = new Set([
  "Love how fast it replies, contact me at sara@example.com!",
  "Switching between referrer and seeker feels super clear now.",
  "Great UX on mobile +36705411424",
  "Great UX on mobile +36305550199",
]);

const LEAKED_TEST_REFERRER_IDS = new Set(["a78d72ff-94ed-4c0b-af12-3e84f7b7e5ea"]);

function isLeakedTestReferrer(r: ReferrerRecord): boolean {
  if (LEAKED_TEST_REFERRER_IDS.has(r.id)) return true;
  if (LEAKED_TEST_REFERRER_PHONES.has(r.phone)) return true;
  if (r.company.trim().toLowerCase() === "example" && r.verificationMethod === "linkedin") {
    return true;
  }
  if (r.companyDomain === "wise.com" && r.name === "Anna") return true;
  if (r.companyDomain === "prezi.com" && r.name === "Peter") return true;
  if (
    r.linkedinUrl === "https://www.linkedin.com/in/tariq-bt" ||
    r.linkedinUrl === "https://www.linkedin.com/in/maya-eaton"
  ) {
    return true;
  }
  return false;
}

function isLeakedTestRequest(req: ReferralRequestRecord): boolean {
  return (
    LEAKED_TEST_REFERRER_PHONES.has(req.referrerPhone) ||
    (req.seekerPhone ? LEAKED_TEST_SEEKER_PHONES.has(req.seekerPhone) : false) ||
    LEAKED_TEST_SESSION_IDS.has(req.seekerSessionId)
  );
}

/**
 * Removes any automated Vitest fixtures (e.g. Wise / Prezi) that leaked into shared storage
 * before test isolation was enforced, while preserving all real referrers and seekers.
 */
export function purgeLeakedTestFixturesFromStore(): boolean {
  let changed = false;
  for (const [id, r] of referrers.entries()) {
    if (isLeakedTestReferrer(r)) {
      referrers.delete(id);
      changed = true;
    }
  }
  for (const [id, req] of referralRequests.entries()) {
    if (isLeakedTestRequest(req)) {
      referralRequests.delete(id);
      changed = true;
    }
  }
  for (const sid of Array.from(onboardedSeekerIds)) {
    if (LEAKED_TEST_SESSION_IDS.has(sid)) {
      onboardedSeekerIds.delete(sid);
      changed = true;
    }
  }
  for (let i = pilotLeads.length - 1; i >= 0; i--) {
    const lead = pilotLeads[i];
    if (lead && (lead.sessionId === "emp-1" || lead.note === "Acme Labs, hr@acmelabs.io")) {
      pilotLeads.splice(i, 1);
      changed = true;
    }
  }
  for (let i = userFeedbackList.length - 1; i >= 0; i--) {
    const fb = userFeedbackList[i];
    if (
      fb &&
      ((fb.sessionId && LEAKED_TEST_SESSION_IDS.has(fb.sessionId)) ||
        LEAKED_TEST_FEEDBACK_MESSAGES.has(fb.message))
    ) {
      userFeedbackList.splice(i, 1);
      changed = true;
    }
  }
  return changed;
}

export async function hydrateVouchStore(): Promise<void> {
  const snap = await readPersistentJson<StoreSnapshot>(STORE_SNAPSHOT_KEY);
  if (!snap) return;
  let dirty = false;

  if (Array.isArray(snap.referrers)) {
    for (const r of snap.referrers) {
      if (r && typeof r.id === "string") {
        if (isLeakedTestReferrer(r)) {
          dirty = true;
          continue;
        }
        const normalized: ReferrerRecord = {
          ...r,
          verificationMethod: r.verificationMethod ?? (r.linkedinUrl ? "linkedin" : "work_email"),
        };
        // Migrate any legacy record that still had a plaintext email to a one-way hash and drop raw email
        if (normalized.email) {
          if (!normalized.emailHash) {
            normalized.emailHash = await hashWorkEmail(normalized.email);
          }
          delete normalized.email;
          dirty = true;
        }
        referrers.set(normalized.id, normalized);
      }
    }
  }
  if (Array.isArray(snap.referralRequests)) {
    for (const req of snap.referralRequests) {
      if (req && typeof req.id === "string") {
        if (isLeakedTestRequest(req)) {
          dirty = true;
          continue;
        }
        referralRequests.set(req.id, req);
      }
    }
  }
  if (Array.isArray(snap.onboardedSeekerIds)) {
    for (const sid of snap.onboardedSeekerIds) {
      if (typeof sid === "string") {
        if (LEAKED_TEST_SESSION_IDS.has(sid)) {
          dirty = true;
          continue;
        }
        onboardedSeekerIds.add(sid);
      }
    }
  }
  if (Array.isArray(snap.pilotLeads)) {
    const existingIds = new Set(pilotLeads.map((p) => p.id));
    for (const lead of snap.pilotLeads) {
      if (lead && typeof lead.id === "string" && !existingIds.has(lead.id)) {
        if (lead.sessionId === "emp-1" || lead.note === "Acme Labs, hr@acmelabs.io") {
          dirty = true;
          continue;
        }
        pilotLeads.push(lead);
        existingIds.add(lead.id);
      }
    }
  }
  if (Array.isArray(snap.userFeedbackList)) {
    const existingFb = new Set(userFeedbackList.map((f) => f.id));
    for (const fb of snap.userFeedbackList) {
      if (fb && typeof fb.id === "string" && !existingFb.has(fb.id)) {
        if (
          (fb.sessionId && LEAKED_TEST_SESSION_IDS.has(fb.sessionId)) ||
          LEAKED_TEST_FEEDBACK_MESSAGES.has(fb.message)
        ) {
          dirty = true;
          continue;
        }
        userFeedbackList.push(fb);
        existingFb.add(fb.id);
      }
    }
  }

  if (Array.isArray(snap.seekerProfiles)) {
    for (const sp of snap.seekerProfiles) {
      if (sp && typeof sp.key === "string") {
        seekerProfiles.set(sp.key, sp);
      }
    }
  }
  if (Array.isArray(snap.proEntitlements)) {
    for (const pe of snap.proEntitlements) {
      if (pe && typeof pe.key === "string") {
        proEntitlements.set(pe.key, pe);
      }
    }
  }
  if (Array.isArray(snap.waitingSeekers)) {
    for (const ws of snap.waitingSeekers) {
      if (ws && typeof ws.id === "string" && typeof ws.sessionId === "string") {
        const key = `${ws.sessionId}:${ws.jobCompany.trim().toLowerCase()}`;
        waitingSeekers.set(key, ws);
      }
    }
  }
  if (Array.isArray(snap.paidPartners)) {
    const existingPartners = new Set(paidPartners.map((p) => p.stripeSessionId));
    for (const pp of snap.paidPartners) {
      if (
        pp &&
        typeof pp.stripeSessionId === "string" &&
        !existingPartners.has(pp.stripeSessionId)
      ) {
        paidPartners.push(pp);
        existingPartners.add(pp.stripeSessionId);
      }
    }
  }

  if (snap.visitors && typeof snap.visitors === "object") {
    if (Array.isArray(snap.visitors.visitorKeys)) {
      for (const vk of snap.visitors.visitorKeys) {
        if (typeof vk === "string" && vk.trim()) {
          visitorKeySet.add(vk);
        }
      }
    }
    if (
      typeof snap.visitors.totalVisits === "number" &&
      snap.visitors.totalVisits > totalSiteVisits
    ) {
      totalSiteVisits = snap.visitors.totalVisits;
    }
    if (snap.visitors.countryCounts && typeof snap.visitors.countryCounts === "object") {
      for (const [code, count] of Object.entries(snap.visitors.countryCounts)) {
        const norm = normalizeCountryCode(code);
        if (norm && typeof count === "number" && count > (visitorCountryCounts.get(norm) ?? 0)) {
          visitorCountryCounts.set(norm, count);
        }
      }
    }
    if (snap.visitors.sourceCounts && typeof snap.visitors.sourceCounts === "object") {
      for (const [src, count] of Object.entries(snap.visitors.sourceCounts)) {
        const norm = normalizeVisitSource(src);
        if (norm && typeof count === "number" && count > (visitorSourceCounts.get(norm) ?? 0)) {
          visitorSourceCounts.set(norm, count);
        }
      }
    }
  }

  // Also scrub any in-memory leaked fixtures if present
  if (purgeLeakedTestFixturesFromStore()) {
    dirty = true;
  }

  // Persist the cleaned snapshot back to Upstash immediately so Wise/Prezi disappear permanently
  if (dirty) {
    await persistVouchStore();
  }
}

export async function persistVouchStore(): Promise<boolean> {
  const countryCounts: Record<string, number> = {};
  for (const [code, count] of visitorCountryCounts.entries()) {
    countryCounts[code] = count;
  }
  const sourceCounts: Record<string, number> = {};
  for (const [src, count] of visitorSourceCounts.entries()) {
    sourceCounts[src] = count;
  }
  const snap: StoreSnapshot = {
    // Zero-retention guarantee: raw work emails are never persisted to Upstash/KV
    referrers: Array.from(referrers.values()).map(stripEmailForStorage),
    referralRequests: Array.from(referralRequests.values()),
    onboardedSeekerIds: Array.from(onboardedSeekerIds),
    pilotLeads: [...pilotLeads],
    userFeedbackList: [...userFeedbackList],
    seekerProfiles: Array.from(seekerProfiles.values()),
    proEntitlements: Array.from(proEntitlements.values()),
    waitingSeekers: Array.from(waitingSeekers.values()),
    paidPartners: [...paidPartners],
    visitors: {
      visitorKeys: Array.from(visitorKeySet).slice(-MAX_VISITOR_KEYS),
      totalVisits: Math.max(totalSiteVisits, visitorKeySet.size),
      countryCounts,
      sourceCounts,
    },
  };
  return writePersistentJson(STORE_SNAPSHOT_KEY, snap);
}

export async function hashVerificationCode(referrerId: string, code: string): Promise<string> {
  const salt =
    getServerEnv("VOUCH_SIGNING_SECRET") ||
    getServerEnv("LINQ_WEBHOOK_SECRET") ||
    "vouch-otp-hash-salt-v1";
  const payload = `${salt}:${referrerId.trim()}:${code.trim()}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `vc_${hex.slice(0, 32)}`;
}

function constantTimeStringEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

type SignedPendingReferrerPayload = {
  kind: "referrer_verify_v2";
  referrer: ReferrerRecord;
};

/**
 * Creates an HMAC-SHA256 signed token carrying the pending referrer registration
 * with BOTH raw work email AND plaintext 6-digit OTP stripped (stores only SHA-256 hash of OTP!).
 * Survives Cloudflare Worker isolate switches so verification NEVER fails with "not found".
 */
export async function createReferrerVerificationToken(
  referrer: ReferrerRecord,
  secretOverride?: string,
): Promise<string> {
  const safeRef = stripEmailForStorage(referrer);
  const codeHash = safeRef.verifyCode
    ? await hashVerificationCode(safeRef.id, safeRef.verifyCode)
    : safeRef.verifyCodeHash;
  safeRef.verifyCode = "";
  if (codeHash) {
    safeRef.verifyCodeHash = codeHash;
  }
  const payload: SignedPendingReferrerPayload = {
    kind: "referrer_verify_v2",
    referrer: safeRef,
  };
  return signJsonToken(payload, secretOverride);
}

/**
 * Verifies a referrer's 6-digit work-email code using EITHER the in-memory/hydrated store
 * OR the stateless HMAC-signed `verificationToken` (comparing hashed OTP — never plaintext in token!).
 */
export async function verifyReferrerCodeStateless(params: {
  referrerId: string;
  code: string;
  verificationToken?: string;
  nowMs?: number;
  signingSecret?: string;
}): Promise<{ ok: true; referrer: ReferrerRecord } | { ok: false; error: string }> {
  const now = params.nowMs ?? Date.now();
  await hydrateVouchStore();

  const cleanId = params.referrerId.trim();
  // If the referrer isn't in this Worker isolate's Map, restore them safely from the HMAC-signed token
  if (!referrers.has(cleanId) && params.verificationToken) {
    const decoded = await verifyJsonToken<SignedPendingReferrerPayload>(
      params.verificationToken,
      params.signingSecret,
    );
    if (
      decoded &&
      decoded.kind === "referrer_verify_v2" &&
      decoded.referrer &&
      decoded.referrer.id === cleanId
    ) {
      referrers.set(decoded.referrer.id, decoded.referrer);
    }
  }

  const ref = referrers.get(cleanId);
  if (!ref) {
    return { ok: false, error: "Referrer registration not found." };
  }
  if (ref.verified) {
    delete ref.email;
    return { ok: true, referrer: ref };
  }
  if (now > ref.verifyExpiresAt) {
    return {
      ok: false,
      error: "Verification code expired. Please submit the form again for a fresh code.",
    };
  }

  const cleanCode = params.code.trim();
  let codeMatches = false;
  if (ref.verifyCodeHash) {
    const candidateHash = await hashVerificationCode(ref.id, cleanCode);
    codeMatches = constantTimeStringEqual(candidateHash, ref.verifyCodeHash);
  } else if (ref.verifyCode) {
    codeMatches = constantTimeStringEqual(ref.verifyCode, cleanCode);
  }

  if (!codeMatches) {
    return { ok: false, error: "Incorrect verification code." };
  }

  ref.verified = true;
  ref.verifiedAt = now;
  delete ref.email;
  ref.verifyCode = "";
  delete ref.verifyCodeHash;
  await persistVouchStore();
  return { ok: true, referrer: ref };
}
