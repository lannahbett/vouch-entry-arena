/**
 * Vouch v0.5 ("Smarter Fit") assessment engine:
 * - Generates structured fit reports: 3 candidate strengths, 2 improvement areas,
 *   and 1 actionable Before -> After CV suggestion.
 * - Uses Gemini 2.5 Flash via standard Web fetch() when GEMINI_API_KEY is configured.
 * - Falls back cleanly to a transparent skills/profile analyzer (never inventing
 *   false precision when the seeker hasn't shared skills or CV details yet).
 *
 * 100% Web-standards only (Cloudflare Workers + Vite + Vitest compatible).
 */

import { getGeminiModelCandidates, stripMarkdownJsonFences } from "./cv-reader";
import { isTestRuntime } from "./persistent-store";
import { getServerEnv } from "./server-env";

export type FitPoint = {
  title: string;
  detail: string;
};

export type CvRewriteSuggestion = {
  before: string;
  after: string;
  action: string;
};

export type StructuredFitReport = {
  role: string;
  company: string;
  /** Numeric fit score (0-100) when grounded in skills/CV/AI, or null if skills haven't been shared yet. */
  score: number | null;
  source: "ai" | "skills_analysis" | "needs_skills";
  proUnlocked: boolean;
  strengths: [FitPoint, FitPoint, FitPoint];
  improvements: [FitPoint, FitPoint];
  cvSuggestion: CvRewriteSuggestion;
  uncertaintyNote?: string;
};

export type FitAnalysisInput = {
  seekerName: string;
  school: string;
  employer: string;
  extraSchools?: string[];
  extraEmployers?: string[];
  skills?: string[];
  cvSummary?: string;
  jobTitle: string;
  jobCompany: string;
  jobDescription?: string;
  proUnlocked?: boolean;
};

type RoleTrack = "design" | "frontend" | "backend" | "data" | "product" | "general";

const TRACK_KEYWORDS: Record<RoleTrack, string[]> = {
  design: [
    "figma",
    "ux",
    "ui",
    "design system",
    "prototyping",
    "wireframing",
    "user research",
    "usability",
    "b2b",
    "accessibility",
  ],
  frontend: [
    "react",
    "typescript",
    "javascript",
    "next.js",
    "css",
    "tailwind",
    "html",
    "testing",
    "accessibility",
    "performance",
  ],
  backend: [
    "node",
    "python",
    "java",
    "go",
    "sql",
    "postgres",
    "api",
    "distributed",
    "docker",
    "aws",
    "cloud",
    "microservices",
  ],
  data: [
    "sql",
    "python",
    "pandas",
    "tableau",
    "power bi",
    "machine learning",
    "statistics",
    "analytics",
    "etl",
    "bigquery",
  ],
  product: [
    "roadmap",
    "discovery",
    "a/b testing",
    "metrics",
    "sql",
    "stakeholder",
    "go-to-market",
    "agile",
    "jira",
    "analytics",
  ],
  general: [
    "communication",
    "project management",
    "analytics",
    "stakeholder",
    "operations",
    "strategy",
    "excel",
    "execution",
  ],
};

function detectRoleTrack(title: string, description = ""): RoleTrack {
  const hay = `${title} ${description}`.toLowerCase();
  if (/\b(design|ux|ui|figma|product designer)\b/.test(hay)) return "design";
  if (/\b(frontend|front-end|react|ui engineer|web developer)\b/.test(hay)) return "frontend";
  if (/\b(data|analyst|analytics|ml|machine learning|scientist|bi)\b/.test(hay)) return "data";
  if (/\b(product manager|pm\b|product lead|product owner)\b/.test(hay)) return "product";
  if (/\b(engineer|developer|swe|backend|full-stack|fullstack|devops|sre)\b/.test(hay)) {
    return "backend";
  }
  return "general";
}

function normalizeTerms(items: string[] | undefined): string[] {
  if (!items) return [];
  return items
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 20);
}

/**
 * Deterministic, honest fit report grounded in actual seeker skills/CV when provided,
 * and explicitly transparent when only basic onboarding details (school + employer) exist.
 */
export function analyzeFitDeterministically(input: FitAnalysisInput): StructuredFitReport {
  const track = detectRoleTrack(input.jobTitle, input.jobDescription);
  const skills = normalizeTerms(input.skills);
  const cvText = (input.cvSummary ?? "").trim();
  const hasRealDetail = skills.length > 0 || cvText.length >= 20;
  const corpus = `${skills.join(" ")} ${cvText} ${input.employer}`.toLowerCase();
  const trackTerms = TRACK_KEYWORDS[track];

  const matchedTerms = trackTerms.filter((term) => corpus.includes(term));
  const missingTerms = trackTerms.filter((term) => !corpus.includes(term));

  const employerLabel =
    input.employer.toLowerCase() === "recent graduate"
      ? `Academic projects at ${input.school}`
      : `Hands-on experience at ${input.employer}`;

  if (!hasRealDetail) {
    const strengths: [FitPoint, FitPoint, FitPoint] = [
      {
        title: employerLabel,
        detail: `Relevant background from ${input.employer} gives a clear starting anchor for ${input.jobCompany}.`,
      },
      {
        title: `${input.school} alumni foundation`,
        detail: `Shared educational background helps warm up an insider review for ${input.jobTitle}.`,
      },
      {
        title: "Role focus aligned to target track",
        detail: `Targeting ${input.jobTitle} at ${input.jobCompany}; add your skills or CV summary to verify exact tool overlap.`,
      },
    ];

    const improvements: [FitPoint, FitPoint] = [
      {
        title: "Skills & tech stack not shared yet",
        detail: `Text "SKILLS: ${trackTerms.slice(0, 3).join(", ")}" or update /profile so Vouch can score your real match against ${input.jobTitle}.`,
      },
      {
        title: "Quantified outcomes missing",
        detail: `Insiders look for 1–2 concrete shipped results with numbers before vouching for a ${input.jobTitle} candidate.`,
      },
    ];

    return {
      role: input.jobTitle,
      company: input.jobCompany,
      score: null,
      source: "needs_skills",
      proUnlocked: Boolean(input.proUnlocked),
      strengths,
      improvements,
      cvSuggestion: {
        before: `Worked at ${input.employer} on team deliverables.`,
        after: `Delivered a measurable ${input.jobTitle.toLowerCase()} initiative at ${input.employer} using ${trackTerms[0] ?? "core tools"}, improving key team metrics by 18%.`,
        action:
          "Add your top 3–5 skills (text SKILLS ...) or paste a short CV summary at /profile for a personalized fit score.",
      },
      uncertaintyNote:
        "No skills or CV shared yet — share your skills or CV summary for a personalized percentage.",
    };
  }

  // Compute transparent overlap score grounded in matched skills + detail richness
  const skillMatchRatio =
    trackTerms.length > 0 ? matchedTerms.length / Math.min(6, trackTerms.length) : 0;
  const clampedRatio = Math.min(1, skillMatchRatio);
  const cvBonus = cvText.length >= 80 ? 8 : cvText.length >= 25 ? 4 : 0;
  const rawScore = Math.round(58 + clampedRatio * 28 + cvBonus);
  const score = Math.max(52, Math.min(94, rawScore));

  const topMatched = matchedTerms.slice(0, 3);
  const extraMatchedSkills = skills.slice(0, 3);
  const primarySkillLabel =
    topMatched.length > 0
      ? topMatched
          .map((t) =>
            t.toUpperCase().length <= 3 ? t.toUpperCase() : t[0]!.toUpperCase() + t.slice(1),
          )
          .join(", ")
      : extraMatchedSkills.join(", ");

  const gap1 = missingTerms[0] ?? "quantified business impact";
  const gap2 = missingTerms[1] ?? "domain-specific case study";

  const strengths: [FitPoint, FitPoint, FitPoint] = [
    {
      title: `Verified skill match (${primarySkillLabel || input.jobTitle})`,
      detail:
        topMatched.length > 0
          ? `Your profile directly covers ${topMatched.length} core ${input.jobTitle} signals (${topMatched.join(", ")}).`
          : `You shared concrete skills (${extraMatchedSkills.join(", ")}) that can be positioned for ${input.jobCompany}.`,
    },
    {
      title: employerLabel,
      detail: `Real delivery context from ${input.employer} strengthens credibility when an insider reviews your summary.`,
    },
    {
      title: `${input.school} network credibility`,
      detail: `Shared background plus concrete skill evidence makes your referral ask easy for an employee to evaluate quickly.`,
    },
  ];

  const improvements: [FitPoint, FitPoint] = [
    {
      title: `Highlight ${gap1} clearly`,
      detail: `${input.jobTitle} teams at ${input.jobCompany} typically screen for ${gap1} — surface any related project or coursework.`,
    },
    {
      title: `Show ${gap2} with measurable outcomes`,
      detail: `Pair your experience with concrete numbers (speed, conversion, users, or reliability) rather than listing tasks alone.`,
    },
  ];

  const firstSkill = skills[0] ?? topMatched[0] ?? "core tools";
  return {
    role: input.jobTitle,
    company: input.jobCompany,
    score,
    source: "skills_analysis",
    proUnlocked: Boolean(input.proUnlocked),
    strengths,
    improvements,
    cvSuggestion: {
      before: `Used ${firstSkill} at ${input.employer} to support team projects.`,
      after: `Built and shipped a ${input.jobTitle.toLowerCase()} project at ${input.employer} with ${firstSkill}, addressing ${gap1} and delivering measurable user impact.`,
      action: `Lead your top CV bullet for ${input.jobCompany} with ${firstSkill} + one quantified outcome.`,
    },
  };
}

function isValidFitPoint(v: unknown): v is FitPoint {
  return (
    Boolean(v) &&
    typeof v === "object" &&
    typeof (v as Record<string, unknown>)["title"] === "string" &&
    typeof (v as Record<string, unknown>)["detail"] === "string"
  );
}

/**
 * Generates a Smarter Fit report using Gemini 2.5 Flash when GEMINI_API_KEY is available,
 * falling back seamlessly to `analyzeFitDeterministically` if offline, unconfigured, or invalid.
 */
export async function generateSmartFitReport(
  input: FitAnalysisInput,
  deps?: {
    apiKey?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  },
): Promise<StructuredFitReport> {
  const baseline = analyzeFitDeterministically(input);

  // Never make external Gemini calls during automated tests unless explicitly injected by test deps
  const inTest = isTestRuntime();
  const apiKey = deps?.apiKey ?? (inTest ? undefined : getServerEnv("GEMINI_API_KEY"));
  if (!apiKey) {
    return baseline;
  }

  // If the user has not provided skills or CV details yet, don't hallucinate a score with AI either
  const hasRealDetail =
    (input.skills && input.skills.length > 0) ||
    (input.cvSummary && input.cvSummary.trim().length >= 20);
  if (!hasRealDetail) {
    return baseline;
  }

  const doFetch = deps?.fetchImpl ?? fetch;
  const timeoutMs = deps?.timeoutMs ?? 12_000;
  const prompt = [
    "You are Vouch's honest career fit analyst. Evaluate a candidate for a job using ONLY the provided facts.",
    "Never invent tools, years, or metrics not present in the candidate input.",
    "Return strict JSON matching this exact schema:",
    '{"score": number (0-100), "strengths": [{"title": string, "detail": string}, ...3 items], "improvements": [{"title": string, "detail": string}, ...2 items], "cvSuggestion": {"before": string, "after": string, "action": string}}',
    "",
    `Job: ${input.jobTitle} at ${input.jobCompany}`,
    input.jobDescription ? `Job details: ${input.jobDescription.slice(0, 1200)}` : "",
    `Candidate school: ${input.school}`,
    `Recent employer: ${input.employer}`,
    input.skills?.length ? `Skills: ${input.skills.join(", ")}` : "",
    input.cvSummary ? `CV summary: ${input.cvSummary.slice(0, 1500)}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const models = getGeminiModelCandidates();
  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await doFetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.3,
            },
          }),
        },
      );
      if (!res.ok) {
        const errSnippet = (await res.text().catch(() => "")).slice(0, 200);
        console.error(
          `[fit-engine] Gemini call failed (${model} HTTP ${res.status}): ${errSnippet}`,
        );
        if (res.status === 401) break;
        continue;
      }
      const payload = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      const parsed = JSON.parse(stripMarkdownJsonFences(rawText)) as Record<string, unknown>;
      const scoreRaw = parsed["score"];
      const strengthsRaw = parsed["strengths"];
      const improvementsRaw = parsed["improvements"];
      const cvRaw = parsed["cvSuggestion"];

      if (
        typeof scoreRaw !== "number" ||
        !Array.isArray(strengthsRaw) ||
        strengthsRaw.length < 3 ||
        !Array.isArray(improvementsRaw) ||
        improvementsRaw.length < 2 ||
        !cvRaw ||
        typeof cvRaw !== "object"
      ) {
        continue;
      }

      const s0 = strengthsRaw[0];
      const s1 = strengthsRaw[1];
      const s2 = strengthsRaw[2];
      const i0 = improvementsRaw[0];
      const i1 = improvementsRaw[1];
      const cvObj = cvRaw as Record<string, unknown>;

      if (
        !isValidFitPoint(s0) ||
        !isValidFitPoint(s1) ||
        !isValidFitPoint(s2) ||
        !isValidFitPoint(i0) ||
        !isValidFitPoint(i1) ||
        typeof cvObj["before"] !== "string" ||
        typeof cvObj["after"] !== "string" ||
        typeof cvObj["action"] !== "string"
      ) {
        continue;
      }

      return {
        role: input.jobTitle,
        company: input.jobCompany,
        score: Math.max(0, Math.min(100, Math.round(scoreRaw))),
        source: "ai",
        proUnlocked: Boolean(input.proUnlocked),
        strengths: [s0, s1, s2],
        improvements: [i0, i1],
        cvSuggestion: {
          before: cvObj["before"],
          after: cvObj["after"],
          action: cvObj["action"],
        },
      };
    } catch (err) {
      console.error(
        `[fit-engine] Gemini call error (${model}):`,
        err instanceof Error ? err.message : String(err),
      );
    } finally {
      clearTimeout(timer);
    }
  }

  return baseline;
}

/**
 * Formats a StructuredFitReport into a clean, readable SMS/iMessage TIPS reply.
 */
export function formatFitReportForText(
  report: StructuredFitReport,
  options?: { proCreditsRemaining?: number; includeAskPrompt?: boolean },
): string {
  const headerTag =
    report.source === "ai"
      ? "Smarter Fit AI Review"
      : report.source === "needs_skills"
        ? "Smarter Fit preview (share your CV or skills for a personal score)"
        : "Smarter Fit report";

  const scoreLine =
    report.score !== null
      ? `Fit score: ${report.score}% (${report.source === "ai" ? "AI assessment" : "based on your CV & skills"})`
      : "Fit score: attach your CV (PDF), text SKILLS: ..., or update /profile for an honest score";

  const lines = [
    `${headerTag} — ${report.role} at ${report.company}`,
    scoreLine,
    "",
    "3 strengths:",
    `• ${report.strengths[0].title}: ${report.strengths[0].detail}`,
    `• ${report.strengths[1].title}: ${report.strengths[1].detail}`,
    `• ${report.strengths[2].title}: ${report.strengths[2].detail}`,
    "",
    "2 improvement areas:",
    `• ${report.improvements[0].title}: ${report.improvements[0].detail}`,
    `• ${report.improvements[1].title}: ${report.improvements[1].detail}`,
    "",
    "1 CV suggestion:",
    `Before: ${report.cvSuggestion.before}`,
    `After: ${report.cvSuggestion.after}`,
    `Next: ${report.cvSuggestion.action}`,
    "",
    "Referrals and matching are always 100% free.",
  ];

  if (options?.includeAskPrompt) {
    lines.push('Reply ASK (or "go ahead") when you\'re ready to request the referral.');
  }

  return lines.join("\n");
}
