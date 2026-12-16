/**
 * Privacy-first PDF / plain-text CV reader for Vouch (v0.5.4).
 *
 * - Primary path: passes PDF bytes natively to Gemini 2.5 Flash via `inlineData`
 *   (`application/pdf`), extracting structured skills, schools, employers, and a
 *   redacted factual summary — zero heavy PDF parser dependencies needed on Cloudflare Workers!
 * - Fallback path (when GEMINI_API_KEY is not configured yet): extracts readable ASCII/UTF-8
 *   text from PDF streams or plain text and detects real skills & background cleanly.
 * - Privacy guarantee: raw PDF bytes are NEVER persisted to Upstash/KV.
 */

import { isTestRuntime } from "./persistent-store";
import { getServerEnv } from "./server-env";

export const MAX_CV_BYTES = 4 * 1024 * 1024; // 4 MB limit safe for Workers & Gemini inlineData

export type ExtractedCvProfile = {
  ok: true;
  source: "ai_pdf" | "text_fallback";
  fileName?: string;
  summary: string;
  skills: string[];
  schools: string[];
  employers: string[];
};

export type CvExtractionResult = ExtractedCvProfile | { ok: false; error: string };

const KNOWN_SKILL_PATTERNS: { label: string; re: RegExp }[] = [
  { label: "React", re: /\breact(?:\.js)?\b/i },
  { label: "TypeScript", re: /\btypescript\b/i },
  { label: "JavaScript", re: /\bjavascript\b/i },
  { label: "Next.js", re: /\bnext\.?js\b/i },
  { label: "Node.js", re: /\bnode(?:\.js)?\b/i },
  { label: "Python", re: /\bpython\b/i },
  { label: "Java", re: /\bjava\b(?!script)/i },
  { label: "SQL", re: /\b(?:sql|postgresql|postgres|mysql|bigquery)\b/i },
  { label: "AWS", re: /\b(?:aws|amazon web services)\b/i },
  { label: "Docker", re: /\bdocker\b/i },
  { label: "Kubernetes", re: /\bkubernetes|k8s\b/i },
  { label: "Figma", re: /\bfigma\b/i },
  { label: "UX Research", re: /\bux\s*research|user\s*research|usability\b/i },
  { label: "Design Systems", re: /\bdesign\s*systems?\b/i },
  { label: "Product Management", re: /\bproduct\s*management|roadmap\b/i },
  { label: "Agile / Scrum", re: /\bagile|scrum\b/i },
  { label: "Data Analysis", re: /\bdata\s*analy(?:sis|tics)|tableau|power\s*bi\b/i },
  { label: "Machine Learning", re: /\bmachine\s*learning|deep\s*learning|pytorch|tensorflow\b/i },
  { label: "SAP", re: /\bsap\b/i },
  { label: "Salesforce", re: /\bsalesforce\b/i },
  { label: "Excel", re: /\bexcel\b/i },
  { label: "Order Management", re: /\border\s*management|supply\s*chain|procurement\b/i },
  { label: "Customer Operations", re: /\bcustomer\s*(?:success|operations|support)|crm\b/i },
  { label: "Stakeholder Management", re: /\bstakeholder\b/i },
  { label: "HR / Recruiting", re: /\btalent\s*acquisition|recruiting|human\s*resources|hrbp\b/i },
];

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

/**
 * Lightweight zero-dependency text extractor for plain-text CVs and uncompressed PDF literal strings.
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

  // Pull printable PDF literal strings `(...)` outside binary image streams
  const fragments: string[] = [];
  const literalRe = /\(([^()\\]{2,180}(?:\\.[^()\\]{0,80})*)\)/g;
  let match: RegExpExecArray | null = literalRe.exec(decoded);
  while (match !== null && fragments.length < 400) {
    const raw = (match[1] ?? "")
      .replace(/\\n|\\r|\\t/g, " ")
      .replace(/\\([()\\])/g, "$1")
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (raw.length >= 2 && /[a-zA-Z]{2}/.test(raw)) {
      fragments.push(raw);
    }
    match = literalRe.exec(decoded);
  }

  return fragments.join(" ").replace(/\s+/g, " ").trim().slice(0, 3000);
}

function extractFallbackProfile(rawText: string, fileName?: string): ExtractedCvProfile {
  const cleanText = rawText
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

  const summary =
    cleanText.length >= 25
      ? cleanText.slice(0, 1200)
      : fileName
        ? `Uploaded CV (${fileName}). Add your key skills or connect GEMINI_API_KEY for full PDF parsing.`
        : "Uploaded CV. Add your key skills for deeper fit scoring.";

  return {
    ok: true,
    source: "text_fallback",
    ...(fileName ? { fileName } : {}),
    summary,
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
 * from a Base64-encoded PDF or text CV using Gemini 2.5 Flash natively when configured,
 * falling back cleanly to lightweight text extraction if Gemini is unavailable.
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

  if (apiKey) {
    const doFetch = params.fetchImpl ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 8000);

    try {
      const res = await doFetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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
                      "Read this candidate CV and return strict JSON with ONLY facts explicitly present in the document.",
                      "Do NOT include email addresses, phone numbers, or home street addresses in the output.",
                      'Schema: {"summary": string (3-5 crisp factual sentences covering roles, projects, years, and measurable results), "skills": string[] (up to 15 concrete tools/skills), "schools": string[] (universities/schools attended), "employers": string[] (past and current employers)}',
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

      if (res.ok) {
        const payload = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          const parsed = JSON.parse(text) as Record<string, unknown>;
          const summary =
            typeof parsed["summary"] === "string" ? parsed["summary"].trim().slice(0, 1800) : "";
          const skills = sanitizeStringArray(parsed["skills"], 15);
          const schools = sanitizeStringArray(parsed["schools"], 8);
          const employers = sanitizeStringArray(parsed["employers"], 10);
          if (summary.length >= 15 || skills.length > 0) {
            return {
              ok: true,
              source: "ai_pdf",
              ...(params.fileName ? { fileName: params.fileName } : {}),
              summary: summary || `Skills: ${skills.join(", ")}`,
              skills,
              schools,
              employers,
            };
          }
        }
      }
    } catch {
      // Fall through cleanly to local text fallback
    } finally {
      clearTimeout(timer);
    }
  }

  const fallbackText = extractReadableTextFallback(bytes, mimeType);
  return extractFallbackProfile(fallbackText, params.fileName);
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
  const timer = setTimeout(() => controller.abort(), 6000);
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
