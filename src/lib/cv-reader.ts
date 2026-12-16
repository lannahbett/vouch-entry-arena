/**
 * Privacy-first PDF / plain-text CV reader for Vouch (v0.5.5).
 *
 * - Primary path: sends PDF bytes natively to active Gemini Flash models via `inlineData`
 *   (`application/pdf`), extracting structured skills, schools, employers, and a redacted
 *   factual summary — works on compressed Word / Google Docs / Canva / ReportLab PDFs!
 * - Fallback path (only if Gemini fails or is unconfigured): extracts readable text ONLY
 *   when clean human prose is present. NEVER treats compressed PDF metadata (e.g. ReportLab)
 *   or garbled binary as CV content — instead asks the seeker to paste their CV text.
 * - Privacy guarantee: raw PDF bytes are NEVER persisted to Upstash/KV.
 */

import { isTestRuntime } from "./persistent-store";
import { getServerEnv } from "./server-env";

export const MAX_CV_BYTES = 4 * 1024 * 1024; // 4 MB limit safe for Workers & Gemini inlineData

export const ACTIVE_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-2.5-flash-lite",
] as const;

export type ExtractedCvProfile = {
  ok: true;
  source: "ai_pdf" | "text_fallback";
  modelUsed?: string;
  fileName?: string;
  summary: string;
  skills: string[];
  schools: string[];
  employers: string[];
};

export type CvExtractionResult =
  ExtractedCvProfile | { ok: false; error: string; needsPaste?: boolean; aiError?: string };

const KNOWN_SKILL_PATTERNS: { label: string; re: RegExp }[] = [
  { label: "React", re: /\breact(?:\.js)?\b/i },
  { label: "TypeScript", re: /\btypescript\b/i },
  { label: "JavaScript", re: /\bjavascript\b/i },
  { label: "Next.js", re: /\bnext\.?js\b/i },
  { label: "Tailwind CSS", re: /\btailwind(?:\s*css)?\b/i },
  { label: "Jest", re: /\bjest\b/i },
  { label: "Vitest", re: /\bvitest\b/i },
  { label: "Playwright", re: /\bplaywright\b/i },
  { label: "Cypress", re: /\bcypress\b/i },
  { label: "GraphQL", re: /\bgraphql\b/i },
  { label: "HTML / CSS", re: /\b(?:html5?|css3?)\b/i },
  { label: "Vue", re: /\bvue(?:\.js)?\b/i },
  { label: "Angular", re: /\bangular\b/i },
  { label: "Node.js", re: /\bnode(?:\.js)?\b/i },
  { label: "Python", re: /\bpython\b/i },
  { label: "Java", re: /\bjava\b(?!script)/i },
  { label: "Go", re: /\bgolang\b/i },
  { label: "C# / .NET", re: /\bc#|\.net\b/i },
  { label: "SQL", re: /\b(?:sql|postgresql|postgres|mysql|bigquery)\b/i },
  { label: "AWS", re: /\b(?:aws|amazon web services)\b/i },
  { label: "GCP", re: /\b(?:gcp|google cloud)\b/i },
  { label: "Docker", re: /\bdocker\b/i },
  { label: "Kubernetes", re: /\bkubernetes|k8s\b/i },
  { label: "Git / CI/CD", re: /\b(?:github\s*actions|ci\/cd|gitlab|git)\b/i },
  { label: "Figma", re: /\bfigma\b/i },
  { label: "UX Research", re: /\bux\s*research|user\s*research|usability\b/i },
  { label: "Design Systems", re: /\bdesign\s*systems?\b/i },
  { label: "Product Management", re: /\bproduct\s*management|roadmap\b/i },
  { label: "Agile / Scrum", re: /\bagile|scrum|jira\b/i },
  { label: "Data Analysis", re: /\bdata\s*analy(?:sis|tics)|tableau|power\s*bi\b/i },
  { label: "Machine Learning", re: /\bmachine\s*learning|deep\s*learning|pytorch|tensorflow\b/i },
  { label: "SAP", re: /\bsap\b/i },
  { label: "Salesforce", re: /\bsalesforce\b/i },
  { label: "HubSpot", re: /\bhubspot\b/i },
  { label: "Excel", re: /\bexcel\b/i },
  { label: "Order Management", re: /\border\s*management|supply\s*chain|procurement\b/i },
  { label: "Customer Operations", re: /\bcustomer\s*(?:success|operations|support)|crm\b/i },
  { label: "Stakeholder Management", re: /\bstakeholder\b/i },
  { label: "HR / Recruiting", re: /\btalent\s*acquisition|recruiting|human\s*resources|hrbp\b/i },
  { label: "B2B SaaS", re: /\bb2b|saas\b/i },
];

const PDF_METADATA_NOISE_RE =
  /\b(reportlab|pdf\s*library|www\.reportlab\.com|anonymous|unspecified|skia\/pdf|chromium|quartz\s*pdfcontext|adobe\s*acrobat|adobe\s*indesign|microsoft\s*word|libreoffice|canva|pdfium|ghostscript|fpdf|weasyprint|pypdf|pdfkit|wkhtmltopdf|flatedecode|xobject|mediabox|fontdescriptor)\b/gi;

const CV_SIGNAL_RE =
  /\b(experience|education|skills|summary|engineer|developer|designer|manager|specialist|analyst|coordinator|consultant|architect|intern|university|college|bachelor|master|bsc|msc|mba|worked|built|led|managed|developed|shipped|react|typescript|javascript|python|java|sql|figma|sap|excel|salesforce|tailwind|jest|node|aws|docker|operations|recruiting|marketing|sales|product)\b/i;

function stripDataUrlPrefix(b64: string): string {
  const idx = b64.indexOf(",");
  if (b64.startsWith("data:") && idx !== -1) {
    return b64.slice(idx + 1).trim();
  }
  return b64.trim();
}

export function estimateBase64Bytes(rawBase64: string): number {
  const clean = stripDataUrlPrefix(rawBase64).replace(/\s+/g, "");
  return Math.floor((clean.length * 3) / 4);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(rawBase64: string): Uint8Array {
  const clean = stripDataUrlPrefix(rawBase64).replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function stripMarkdownJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced?.[1] ? fenced[1].trim() : trimmed;
}

export function getGeminiModelCandidates(): string[] {
  const override = getServerEnv("GEMINI_MODEL");
  const list: string[] = [];
  if (override && override.trim()) list.push(override.trim());
  for (const m of ACTIVE_GEMINI_MODELS) {
    if (!list.includes(m)) list.push(m);
  }
  return list;
}

/**
 * Checks whether a single extracted PDF literal string looks like real human prose
 * rather than PDF generator metadata, timestamps, or compressed font/stream garbage.
 */
function isCleanHumanFragment(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 3) return false;
  if (/^D:\d{8,14}/i.test(trimmed)) return false; // PDF creation timestamp
  if (PDF_METADATA_NOISE_RE.test(trimmed)) {
    PDF_METADATA_NOISE_RE.lastIndex = 0;
    return false;
  }
  PDF_METADATA_NOISE_RE.lastIndex = 0;

  // Reject binary/garbled fragments where too few characters are readable letters/digits/spaces
  const readableChars = (trimmed.match(/[a-zA-Z0-9\s.,;:'"()\-/+&#%]/g) ?? []).length;
  if (readableChars / trimmed.length < 0.85) return false;
  const letterCount = (trimmed.match(/[a-zA-Z]/g) ?? []).length;
  if (letterCount < 3 || letterCount / trimmed.length < 0.45) return false;
  return true;
}

/**
 * Lightweight zero-dependency text extractor for plain-text CVs and uncompressed PDF literal strings.
 * Strips PDF producer metadata and garbled binary so compressed PDFs never produce nonsense text.
 */
export function extractReadableTextFallback(bytes: Uint8Array, mimeType: string): string {
  const decoded = new TextDecoder("latin1").decode(bytes);
  const isPdf = mimeType.toLowerCase().includes("pdf") || decoded.startsWith("%PDF-");

  if (!isPdf) {
    return new TextDecoder("utf-8", { fatal: false })
      .decode(bytes)
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 3000);
  }

  // Pull printable PDF literal strings `(...)` only from clean human text chunks
  const fragments: string[] = [];
  const literalRe = /\(([^()\\]{3,220}(?:\\.[^()\\]{0,80})*)\)/g;
  let match: RegExpExecArray | null = literalRe.exec(decoded);
  while (match !== null && fragments.length < 400) {
    const raw = (match[1] ?? "")
      .replace(/\\n|\\r|\\t/g, " ")
      .replace(/\\([()\\])/g, "$1")
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (isCleanHumanFragment(raw)) {
      fragments.push(raw);
    }
    match = literalRe.exec(decoded);
  }

  return fragments.join(" ").replace(/\s+/g, " ").trim().slice(0, 3000);
}

function buildVerifiedFallbackProfile(
  rawText: string,
  fileName?: string,
  aiError?: string,
): CvExtractionResult {
  const cleanText = rawText
    .replace(PDF_METADATA_NOISE_RE, " ")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "")
    .replace(
      /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\b\d{2,4}[\s.-])\d{3,4}[\s.-]?\d{3,5}\b/g,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();

  const skills: string[] = [];
  for (const item of KNOWN_SKILL_PATTERNS) {
    if (item.re.test(cleanText)) {
      skills.push(item.label);
    }
  }

  // Guardrail: NEVER accept compressed/garbled PDF noise as a real CV!
  const wordCount = cleanText.split(/\s+/).filter((w) => /[a-zA-Z]{2}/.test(w)).length;
  const hasRealCvSignal = skills.length > 0 || (wordCount >= 12 && CV_SIGNAL_RE.test(cleanText));
  if (cleanText.length < 40 || !hasRealCvSignal) {
    return {
      ok: false,
      needsPaste: true,
      ...(aiError ? { aiError } : {}),
      error:
        "I couldn't read the text inside this PDF (Word, Google Docs, and Canva PDFs are often compressed). Please paste your CV text or key skills here — for example: SKILLS: React, TypeScript, Tailwind, Jest — and I'll review your fit right away!",
    };
  }

  return {
    ok: true,
    source: "text_fallback",
    ...(fileName ? { fileName } : {}),
    summary: cleanText.slice(0, 1400),
    skills: skills.slice(0, 15),
    schools: [],
    employers: [],
  };
}

function sanitizeStringArray(val: unknown, max: number): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of val) {
    if (typeof item !== "string") continue;
    const clean = item.trim().slice(0, 80);
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Extracts structured skills, schools, employers, and a privacy-safe CV summary
 * from a Base64-encoded PDF or text CV using active Gemini Flash models natively via
 * inline `application/pdf` data. Falls back to clean local text extraction ONLY if
 * Gemini fails AND readable human CV text is present (never returning garbled PDF data).
 */
export async function extractCvFromBase64(params: {
  base64Data: string;
  mimeType?: string;
  fileName?: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<CvExtractionResult> {
  const cleanB64 = stripDataUrlPrefix(params.base64Data).replace(/\s+/g, "");
  if (!cleanB64) {
    return { ok: false, error: "Empty CV file." };
  }

  const approxBytes = estimateBase64Bytes(cleanB64);
  if (approxBytes > MAX_CV_BYTES) {
    return { ok: false, error: "CV file is too large (max 4 MB)." };
  }

  const mimeType = (params.mimeType?.trim() || "application/pdf").toLowerCase();
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(cleanB64);
  } catch {
    return { ok: false, error: "Could not decode CV file." };
  }

  const inTest = isTestRuntime();
  const apiKey = params.apiKey ?? (inTest ? undefined : getServerEnv("GEMINI_API_KEY"));
  let lastAiError: string | undefined;

  if (apiKey) {
    const doFetch = params.fetchImpl ?? fetch;
    const models = getGeminiModelCandidates();
    const perAttemptTimeout = params.timeoutMs ?? 18_000;

    for (const model of models) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), perAttemptTimeout);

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
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      inlineData: {
                        mimeType: mimeType.includes("pdf") ? "application/pdf" : "text/plain",
                        data: cleanB64,
                      },
                    },
                    {
                      text: [
                        "Read this candidate CV document and return strict JSON with ONLY facts explicitly present in the CV.",
                        "Ignore any PDF generator metadata or library names.",
                        "Do NOT include email addresses, phone numbers, or home street addresses in the output.",
                        'Schema: {"summary": string (3-5 crisp factual sentences covering roles, projects, years, and measurable results), "skills": string[] (up to 15 concrete tools, frameworks, and skills), "schools": string[] (universities/schools attended), "employers": string[] (past and current employers)}',
                      ].join("\n"),
                    },
                  ],
                },
              ],
              generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.1,
              },
            }),
          },
        );

        if (!res.ok) {
          const errText = (await res.text().catch(() => "")).slice(0, 220);
          lastAiError = `${model} HTTP ${res.status}: ${errText}`;
          console.error(`[cv-reader] Gemini PDF call failed (${lastAiError})`);
          // Retry next active model on 404 (model unavailable) / 400 / 429 / 5xx; stop immediately on 401/403 bad key
          if (res.status === 401) break;
          continue;
        }

        const payload = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) {
          lastAiError = `${model} returned empty candidate text`;
          console.error(`[cv-reader] ${lastAiError}`);
          continue;
        }

        const parsed = JSON.parse(stripMarkdownJsonFences(rawText)) as Record<string, unknown>;
        const summary =
          typeof parsed["summary"] === "string" ? parsed["summary"].trim().slice(0, 1800) : "";
        const skills = sanitizeStringArray(parsed["skills"], 15);
        const schools = sanitizeStringArray(parsed["schools"], 8);
        const employers = sanitizeStringArray(parsed["employers"], 10);

        if (summary.length >= 15 || skills.length > 0) {
          return {
            ok: true,
            source: "ai_pdf",
            modelUsed: model,
            ...(params.fileName ? { fileName: params.fileName } : {}),
            summary: summary || `Skills: ${skills.join(", ")}`,
            skills,
            schools,
            employers,
          };
        }

        lastAiError = `${model} returned empty JSON fields`;
        console.error(`[cv-reader] ${lastAiError}`);
      } catch (err) {
        lastAiError = `${model} error: ${err instanceof Error ? err.message : String(err)}`;
        console.error(`[cv-reader] ${lastAiError}`);
      } finally {
        clearTimeout(timer);
      }
    }
  }

  const fallbackText = extractReadableTextFallback(bytes, mimeType);
  return buildVerifiedFallbackProfile(fallbackText, params.fileName, lastAiError);
}

/**
 * Downloads a CV attachment (e.g. sent via Linq iMessage) over HTTPS (max 4 MB)
 * and extracts its structured profile cleanly.
 */
export async function extractCvFromAttachmentUrl(params: {
  url: string;
  mimeType?: string;
  fileName?: string;
  apiKey?: string;
  linqApiKey?: string;
  fetchImpl?: typeof fetch;
}): Promise<CvExtractionResult> {
  let parsed: URL;
  try {
    parsed = new URL(params.url.trim());
  } catch {
    return { ok: false, error: "Invalid attachment URL." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "Only HTTPS CV attachments are supported." };
  }

  const inTest = isTestRuntime();
  if (inTest && !params.fetchImpl) {
    return { ok: false, error: "External attachment downloads are disabled in tests." };
  }

  const doFetch = params.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const headers: Record<string, string> = {};
    if (params.linqApiKey && parsed.hostname.toLowerCase().includes("linqapp.com")) {
      headers["Authorization"] = `Bearer ${params.linqApiKey}`;
    }
    const res = await doFetch(parsed.toString(), {
      method: "GET",
      signal: controller.signal,
      headers,
    });
    if (!res.ok) {
      return { ok: false, error: `Could not download CV attachment (HTTP ${res.status}).` };
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength === 0) {
      return { ok: false, error: "Empty CV attachment." };
    }
    if (buf.byteLength > MAX_CV_BYTES) {
      return { ok: false, error: "CV attachment exceeds the 4 MB size limit." };
    }
    const detectedMime = params.mimeType ?? res.headers.get("content-type") ?? "application/pdf";
    return extractCvFromBase64({
      base64Data: bytesToBase64(buf),
      mimeType: detectedMime,
      ...(params.fileName ? { fileName: params.fileName } : {}),
      ...(params.apiKey ? { apiKey: params.apiKey } : {}),
      ...(params.fetchImpl ? { fetchImpl: params.fetchImpl } : {}),
    });
  } catch {
    return { ok: false, error: "Could not download CV attachment in time." };
  } finally {
    clearTimeout(timer);
  }
}
