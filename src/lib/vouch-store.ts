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
import { signJsonToken, verifyJsonToken } from "./signed-token";
import { isWorkEmail, type ConnectorCompany } from "./vouch-data";

export type ReferrerRecord = {
  id: string;
  name: string;
  email: string;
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

const referrers = new Map<string, ReferrerRecord>();
const referralRequests = new Map<string, ReferralRequestRecord>();
const onboardedSeekerIds = new Set<string>();
const pilotLeads: PilotLeadRecord[] = [];
const userFeedbackList: UserFeedbackRecord[] = [];

export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/[^\d]/g, "");
  if (digits.length < 7 || digits.length > 15) return "";
  return `+${digits}`;
}

export function extractEmailDomain(email: string): string {
  const parts = email.trim().toLowerCase().split("@");
  return parts.length === 2 ? (parts[1] ?? "") : "";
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
  email: string;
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
  const email = input.email.trim().toLowerCase();
  const company = input.company.trim();
  const phone = normalizePhone(input.phone);

  if (name.length < 2) {
    return { ok: false, error: "Please enter your name." };
  }
  if (!isWorkEmail(email)) {
    return {
      ok: false,
      error: "Please use your company work email, not a personal email like Gmail.",
    };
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

  const companyDomain = extractEmailDomain(email);
  const schools = splitTags(input.schools);
  const pastEmployers = splitTags(input.pastEmployers);
  const monthlyLimit: 1 | 2 = input.monthlyLimit === 1 ? 1 : 2;
  const verifyCode = generateNumericCode();

  // Reuse existing record for the same work email so retries don't duplicate
  let existing: ReferrerRecord | undefined;
  for (const r of referrers.values()) {
    if (r.email === email) {
      existing = r;
      break;
    }
  }

  const record: ReferrerRecord = {
    id: existing?.id ?? crypto.randomUUID(),
    name,
    email,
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
  return { ok: true, referrer: ref };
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
  excludeReferrerIds?: string[];
}): {
  referrer: ReferrerRecord;
  matchedBy: "school" | "employer";
  matchedValue: string;
} | null {
  const targetCompany = params.companyName.trim().toLowerCase();
  const targetDomain = params.companyDomainHint?.trim().toLowerCase() ?? "";
  const schoolNorm = params.seekerSchool.trim().toLowerCase();
  const employerNorm = params.seekerEmployer.trim().toLowerCase();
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
        (targetDomain === ref.companyDomain || targetDomain.endsWith(`.${ref.companyDomain}`)));

    if (!companyMatches) continue;

    const schoolHit = ref.schools.find((s) => s.trim().toLowerCase() === schoolNorm);
    if (schoolHit) {
      return { referrer: ref, matchedBy: "school", matchedValue: schoolHit };
    }

    const empHit = ref.pastEmployers.find((e) => e.trim().toLowerCase() === employerNorm);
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
export function getConsentHandoffByToken(token: string): {
  seekerName: string;
  seekerSchool: string;
  seekerEmployer: string;
  seekerPhone?: string;
  jobTitle: string;
  jobCompany: string;
  jobUrl?: string;
  fitPercent: number;
  strengths: string[];
} | null {
  const clean = token.trim();
  if (!clean) return null;
  for (const req of referralRequests.values()) {
    if (req.handoffToken === clean && req.status === "approved") {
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
      } = {
        seekerName: req.seekerName,
        seekerSchool: req.seekerSchool,
        seekerEmployer: req.seekerEmployer,
        jobTitle: req.jobTitle,
        jobCompany: req.jobCompany,
        fitPercent: req.fitPercent,
        strengths: req.strengths,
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
  const byDomain = new Map<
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
    const entry = byDomain.get(ref.companyDomain) ?? {
      name: ref.company,
      companyDomain: ref.companyDomain,
      roles: new Set<string>(),
      schools: new Set<string>(),
      count: 0,
    };
    entry.count += 1;
    if (ref.role) entry.roles.add(ref.role);
    for (const s of ref.schools) entry.schools.add(s);
    byDomain.set(ref.companyDomain, entry);
  }

  const list: (ConnectorCompany & { companyDomain: string; verified: true })[] = [];
  for (const entry of byDomain.values()) {
    list.push({
      name: entry.name,
      companyDomain: entry.companyDomain,
      industry: Array.from(entry.roles).slice(0, 2).join(" · ") || "Verified employer",
      city: entry.companyDomain,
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
    byCompanyDomain,
  };
}

export function resetStoreForTests(): void {
  referrers.clear();
  referralRequests.clear();
  onboardedSeekerIds.clear();
  pilotLeads.length = 0;
  userFeedbackList.length = 0;
}

/* ---------- Stateless signed verification tokens + durable snapshot persistence ---------- */

const STORE_SNAPSHOT_KEY = "vouch:store:v1";

type StoreSnapshot = {
  referrers: ReferrerRecord[];
  referralRequests: ReferralRequestRecord[];
  onboardedSeekerIds: string[];
  pilotLeads: PilotLeadRecord[];
  userFeedbackList?: UserFeedbackRecord[];
};

export async function hydrateVouchStore(): Promise<void> {
  const snap = await readPersistentJson<StoreSnapshot>(STORE_SNAPSHOT_KEY);
  if (!snap) return;
  if (Array.isArray(snap.referrers)) {
    for (const r of snap.referrers) {
      if (r && typeof r.id === "string") {
        referrers.set(r.id, r);
      }
    }
  }
  if (Array.isArray(snap.referralRequests)) {
    for (const req of snap.referralRequests) {
      if (req && typeof req.id === "string") {
        referralRequests.set(req.id, req);
      }
    }
  }
  if (Array.isArray(snap.onboardedSeekerIds)) {
    for (const sid of snap.onboardedSeekerIds) {
      if (typeof sid === "string") onboardedSeekerIds.add(sid);
    }
  }
  if (Array.isArray(snap.pilotLeads)) {
    const existingIds = new Set(pilotLeads.map((p) => p.id));
    for (const lead of snap.pilotLeads) {
      if (lead && typeof lead.id === "string" && !existingIds.has(lead.id)) {
        pilotLeads.push(lead);
        existingIds.add(lead.id);
      }
    }
  }
  if (Array.isArray(snap.userFeedbackList)) {
    const existingFb = new Set(userFeedbackList.map((f) => f.id));
    for (const fb of snap.userFeedbackList) {
      if (fb && typeof fb.id === "string" && !existingFb.has(fb.id)) {
        userFeedbackList.push(fb);
        existingFb.add(fb.id);
      }
    }
  }
}

export async function persistVouchStore(): Promise<boolean> {
  const snap: StoreSnapshot = {
    referrers: Array.from(referrers.values()),
    referralRequests: Array.from(referralRequests.values()),
    onboardedSeekerIds: Array.from(onboardedSeekerIds),
    pilotLeads: [...pilotLeads],
    userFeedbackList: [...userFeedbackList],
  };
  return writePersistentJson(STORE_SNAPSHOT_KEY, snap);
}

type SignedPendingReferrerPayload = {
  kind: "referrer_verify_v1";
  referrer: ReferrerRecord;
};

/**
 * Creates an HMAC-SHA256 signed token carrying the pending referrer registration.
 * Survives Cloudflare Worker isolate switches so verification NEVER fails with "not found".
 */
export async function createReferrerVerificationToken(
  referrer: ReferrerRecord,
  secretOverride?: string,
): Promise<string> {
  const payload: SignedPendingReferrerPayload = {
    kind: "referrer_verify_v1",
    referrer,
  };
  return signJsonToken(payload, secretOverride);
}

/**
 * Verifies a referrer's 6-digit work-email code using EITHER the in-memory/hydrated store
 * OR the stateless HMAC-signed `verificationToken` (works across cold Cloudflare Worker isolates!).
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

  // If the referrer isn't in this Worker isolate's Map, restore them safely from the HMAC-signed token
  if (!referrers.has(params.referrerId.trim()) && params.verificationToken) {
    const decoded = await verifyJsonToken<SignedPendingReferrerPayload>(
      params.verificationToken,
      params.signingSecret,
    );
    if (
      decoded &&
      decoded.kind === "referrer_verify_v1" &&
      decoded.referrer &&
      decoded.referrer.id === params.referrerId.trim()
    ) {
      referrers.set(decoded.referrer.id, decoded.referrer);
    }
  }

  const verified = verifyReferrerWorkEmail(params.referrerId, params.code, now);
  if (verified.ok) {
    await persistVouchStore();
  }
  return verified;
}
