/**
 * Privacy-first Shareable Anonymized Fit Cards for Vouch (v0.6).
 *
 * Solves the cold-start & enterprise-trust bottleneck:
 * - Job seekers targeting a company with 0 insiders yet (e.g. Roche) get a zero-PII
 *   shareable Fit Card link they can forward to a friend, alum, or Talent Sourcer.
 * - A hesitant insider can review ONE candidate and reply FLAG (pass to Talent Sourcing
 *   with zero personal endorsement) or YES (refer via their company's official portal
 *   and keep 100% of their internal referral bonus) before ever signing up for ongoing texts.
 *
 * Privacy guarantee: NEVER stores seeker name, phone, email, or raw CV bytes.
 * 100% Web-standards only (Cloudflare Workers + Upstash + Vitest compatible).
 */

import type { StructuredFitReport } from "./fit-engine";
import { readPersistentJson, writePersistentJson } from "./persistent-store";

export const PUBLIC_ORIGIN = "https://vouch-entry-arena.lovable.app";
const FIT_CARD_KEY_PREFIX = "vouch:fitcard:v1:";
const MAX_LOCAL_CARDS = 300;

export type FitCardActionKind = "FLAG" | "YES";

export type ShareableFitCard = {
  id: string;
  createdAt: string;
  role: string;
  company: string;
  sharedBackground: string;
  score: number | null;
  source: StructuredFitReport["source"];
  skills: string[];
  strengths: { title: string; detail: string }[];
  improvements: { title: string; detail: string }[];
  cvSuggestion: { before: string; after: string; action: string };
  flagCount: number;
  yesCount: number;
  lastActionAt?: string;
};

const fitCards = new Map<string, ShareableFitCard>();

export function resetFitCardsForTests() {
  fitCards.clear();
}

function fitCardStorageKey(id: string): string {
  return `${FIT_CARD_KEY_PREFIX}${id.trim().slice(0, 64)}`;
}

function scrubPii(input: string, seekerName?: string): string {
  let out = input
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted email]")
    .replace(
      /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\b\d{2,4}[\s.-])\d{3,4}[\s.-]?\d{3,5}\b|\+\d{8,15}\b/g,
      "[redacted phone]",
    );
  const cleanName = seekerName?.trim();
  if (cleanName && cleanName.length >= 2) {
    const escaped = cleanName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "Candidate");
  }
  return out.replace(/\s+/g, " ").trim();
}

function cleanItems(
  items: { title: string; detail: string }[],
  limit: number,
  seekerName?: string,
): { title: string; detail: string }[] {
  return items
    .filter((i) => i && typeof i.title === "string" && i.title.trim().length > 0)
    .slice(0, limit)
    .map((i) => ({
      title: scrubPii(i.title, seekerName).slice(0, 90),
      detail: scrubPii(i.detail ?? "", seekerName).slice(0, 220),
    }));
}

export function buildFitCardUrl(id: string): string {
  return `${PUBLIC_ORIGIN}/card/${encodeURIComponent(id)}`;
}

export async function createShareableFitCard(
  params: {
    report: Pick<StructuredFitReport, "role" | "company" | "score" | "source" | "cvSuggestion"> & {
      strengths: { title: string; detail: string }[];
      improvements: { title: string; detail: string }[];
    };
    school?: string;
    employer?: string;
    skills?: string[];
    seekerNameToScrub?: string;
  },
  deps?: { writeJson?: typeof writePersistentJson; nowMs?: number },
): Promise<{ card: ShareableFitCard; shareUrl: string }> {
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  const nowIso = new Date(deps?.nowMs ?? Date.now()).toISOString();

  const backgroundParts: string[] = [];
  if (params.school?.trim()) {
    backgroundParts.push(
      `Studied at ${scrubPii(params.school, params.seekerNameToScrub).slice(0, 60)}`,
    );
  }
  if (params.employer?.trim()) {
    backgroundParts.push(
      `Past experience at ${scrubPii(params.employer, params.seekerNameToScrub).slice(0, 60)}`,
    );
  }
  const sharedBackground =
    backgroundParts.length > 0
      ? backgroundParts.join(" · ")
      : "Verified Vouch candidate background";

  const cleanSkills = Array.from(
    new Set(
      (params.skills ?? [])
        .map((s) => scrubPii(s, params.seekerNameToScrub).slice(0, 40))
        .filter(Boolean),
    ),
  ).slice(0, 10);

  const card: ShareableFitCard = {
    id,
    createdAt: nowIso,
    role: scrubPii(params.report.role || "Target Role", params.seekerNameToScrub).slice(0, 80),
    company: scrubPii(params.report.company || "Target Company", params.seekerNameToScrub).slice(
      0,
      60,
    ),
    sharedBackground,
    score: params.report.score,
    source: params.report.source,
    skills: cleanSkills,
    strengths: cleanItems(params.report.strengths, 3, params.seekerNameToScrub),
    improvements: cleanItems(params.report.improvements, 2, params.seekerNameToScrub),
    cvSuggestion: {
      before: scrubPii(params.report.cvSuggestion.before, params.seekerNameToScrub).slice(0, 220),
      after: scrubPii(params.report.cvSuggestion.after, params.seekerNameToScrub).slice(0, 260),
      action: scrubPii(params.report.cvSuggestion.action, params.seekerNameToScrub).slice(0, 220),
    },
    flagCount: 0,
    yesCount: 0,
  };

  if (fitCards.size >= MAX_LOCAL_CARDS) {
    const oldest = fitCards.keys().next().value;
    if (oldest) fitCards.delete(oldest);
  }
  fitCards.set(id, card);

  const writer = deps?.writeJson ?? writePersistentJson;
  await writer(fitCardStorageKey(id), card);

  return { card, shareUrl: buildFitCardUrl(id) };
}

export async function getShareableFitCard(
  id: string,
  deps?: { readJson?: typeof readPersistentJson },
): Promise<ShareableFitCard | null> {
  const cleanId = id.trim();
  if (!/^[a-z0-9_-]{6,32}$/i.test(cleanId)) return null;

  const local = fitCards.get(cleanId);
  if (local) return local;

  const reader = deps?.readJson ?? readPersistentJson;
  const stored = await reader<ShareableFitCard>(fitCardStorageKey(cleanId));
  if (!stored || typeof stored !== "object" || typeof stored.id !== "string") {
    return null;
  }
  fitCards.set(cleanId, stored);
  return stored;
}

export async function recordFitCardAction(
  id: string,
  action: FitCardActionKind,
  deps?: {
    readJson?: typeof readPersistentJson;
    writeJson?: typeof writePersistentJson;
    nowMs?: number;
  },
): Promise<{
  ok: true;
  action: FitCardActionKind;
  message: string;
  card: ShareableFitCard;
} | null> {
  const card = await getShareableFitCard(
    id,
    deps?.readJson ? { readJson: deps.readJson } : undefined,
  );
  if (!card) return null;

  const updated: ShareableFitCard = {
    ...card,
    flagCount: action === "FLAG" ? card.flagCount + 1 : card.flagCount,
    yesCount: action === "YES" ? card.yesCount + 1 : card.yesCount,
    lastActionAt: new Date(deps?.nowMs ?? Date.now()).toISOString(),
  };

  fitCards.set(card.id, updated);
  const writer = deps?.writeJson ?? writePersistentJson;
  await writer(fitCardStorageKey(card.id), updated);

  const message =
    action === "FLAG"
      ? `Flagged for ${updated.company}'s Talent Sourcing team — zero personal endorsement made. Share this anonymized link directly with your Talent Sourcer; candidate contact details remain private.`
      : `Recorded your interest to refer for ${updated.role} at ${updated.company}. To stay 100% HR-compliant and keep 100% of your company's internal referral bonus, submit the candidate through ${updated.company}'s official referral portal (e.g. Workday, SuccessFactors, Taleo). Sign up at /refer to receive future pre-vetted matches by text.`;

  return { ok: true, action, message, card: updated };
}
