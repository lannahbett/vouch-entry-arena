import { createFileRoute } from "@tanstack/react-router";
import { extractCvFromBase64 } from "@/lib/cv-reader";
import { checkRateLimit, getClientRateKey } from "@/lib/rate-limit";
import { signJsonToken, verifyJsonToken } from "@/lib/signed-token";
import {
  deleteSeekerProfile,
  getProEntitlement,
  getSeekerProfile,
  hydrateVouchStore,
  persistVouchStore,
  upsertSeekerProfile,
} from "@/lib/vouch-store";

type ProfileAccessPayload = {
  kind: "profile_access";
  key: string;
  exp: number;
};

function normalizeProfileKeyForToken(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, "");
  return digits.length >= 7 ? digits : raw.trim().toLowerCase();
}

export async function createProfileAccessToken(
  key: string,
  nowMs: number = Date.now(),
): Promise<string> {
  const payload: ProfileAccessPayload = {
    kind: "profile_access",
    key: normalizeProfileKeyForToken(key),
    exp: nowMs + 24 * 60 * 60 * 1000,
  };
  return signJsonToken(payload);
}

async function hasValidProfileToken(
  token: string | null,
  key: string,
  nowMs: number = Date.now(),
): Promise<boolean> {
  if (!token) return false;
  const payload = await verifyJsonToken<ProfileAccessPayload>(token);
  if (!payload || payload.kind !== "profile_access") return false;
  if (typeof payload.exp !== "number" || payload.exp < nowMs) return false;
  return payload.key === normalizeProfileKeyForToken(key);
}

function extractProfileToken(request: Request, body?: Record<string, unknown>): string | null {
  const url = new URL(request.url);
  const fromQuery = url.searchParams.get("token")?.trim();
  if (fromQuery) return fromQuery;
  const fromHeader = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();
  if (fromHeader) return fromHeader;
  if (body && typeof body["profileToken"] === "string" && body["profileToken"].trim()) {
    return body["profileToken"].trim();
  }
  if (body && typeof body["token"] === "string" && body["token"].trim()) {
    return body["token"].trim();
  }
  return null;
}

async function enforceProfileRateLimit(request: Request): Promise<Response | null> {
  const clientKey = await getClientRateKey(request);
  const rl = await checkRateLimit({
    namespace: "profile-api",
    key: clientKey,
    limit: 10,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return Response.json(
      { ok: false, error: "Too many profile requests. Please wait a minute and try again." },
      {
        status: 429,
        headers: {
          "cache-control": "no-store",
          "retry-after": String(rl.retryAfterSeconds),
        },
      },
    );
  }
  return null;
}

export async function handleProfileGet(request: Request): Promise<Response> {
  const limited = await enforceProfileRateLimit(request);
  if (limited) return limited;

  const url = new URL(request.url);
  const key = (url.searchParams.get("phone") ?? url.searchParams.get("key") ?? "").trim();
  if (!key) {
    return Response.json(
      { ok: false, error: "A phone number or profile key is required." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  await hydrateVouchStore();
  const profile = getSeekerProfile(key);

  if (!profile) {
    return Response.json(
      { ok: true, found: false },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  const token = extractProfileToken(request);
  const authenticated = await hasValidProfileToken(token, key);

  // Strict IDOR defense: without a valid signed profileToken, return ONLY { ok: true, found: true }
  if (!authenticated) {
    return Response.json(
      { ok: true, found: true, authenticated: false },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  const pro = getProEntitlement(key);
  return Response.json(
    {
      ok: true,
      found: true,
      authenticated: true,
      profile: {
        schools: profile.schools,
        employers: profile.employers,
        skills: profile.skills,
        hasCvSummary: Boolean(profile.cvSummary),
        ...(profile.name ? { name: profile.name } : {}),
        ...(profile.cvSummary ? { cvSummary: profile.cvSummary } : {}),
        ...(profile.cvFileName ? { cvFileName: profile.cvFileName } : {}),
        updatedAt: new Date(profile.updatedAt).toISOString(),
      },
      pro,
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export async function handleProfilePost(
  request: Request,
  deps?: { apiKey?: string; fetchImpl?: typeof fetch },
): Promise<Response> {
  const limited = await enforceProfileRateLimit(request);
  if (limited) return limited;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  if (!body || typeof body !== "object") {
    return Response.json(
      { ok: false, error: "Request body must be a JSON object." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const raw = body as Record<string, unknown>;
  const key =
    typeof raw["phone"] === "string" && raw["phone"].trim()
      ? raw["phone"].trim()
      : typeof raw["key"] === "string"
        ? raw["key"].trim()
        : "";

  if (key.length < 4) {
    return Response.json(
      {
        ok: false,
        error: "Please enter the mobile number you text Vouch from (e.g. +14155551234).",
      },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  // Strict IDOR defense on update: if a profile already exists for this phone, require valid profileToken!
  await hydrateVouchStore();
  const existingProfile = getSeekerProfile(key);
  if (existingProfile) {
    const providedToken = extractProfileToken(request, raw);
    const valid = await hasValidProfileToken(providedToken, key);
    if (!valid) {
      return Response.json(
        {
          ok: false,
          error:
            "A valid profileToken is required to update an existing profile. Text DELETE from your phone to reset, or use your saved browser session.",
        },
        { status: 401, headers: { "cache-control": "no-store" } },
      );
    }
  }

  // If a real PDF/text CV was uploaded, extract skills, schools, employers & summary (never storing raw PDF bytes!)
  const cvPdfBase64 =
    typeof raw["cvPdfBase64"] === "string" && raw["cvPdfBase64"].trim()
      ? raw["cvPdfBase64"].trim()
      : undefined;
  const cvMimeType =
    typeof raw["cvMimeType"] === "string" && raw["cvMimeType"].trim()
      ? raw["cvMimeType"].trim()
      : "application/pdf";
  const cvFileName =
    typeof raw["cvFileName"] === "string" && raw["cvFileName"].trim()
      ? raw["cvFileName"].trim().slice(0, 120)
      : undefined;

  const manualName = typeof raw["name"] === "string" ? raw["name"].trim() : "";
  const manualSchools = (
    typeof raw["schools"] === "string"
      ? raw["schools"].split(",")
      : Array.isArray(raw["schools"])
        ? (raw["schools"] as string[])
        : []
  )
    .map((s) => String(s).trim())
    .filter(Boolean);
  const manualEmployers = (
    typeof raw["employers"] === "string"
      ? raw["employers"].split(",")
      : Array.isArray(raw["employers"])
        ? (raw["employers"] as string[])
        : []
  )
    .map((s) => String(s).trim())
    .filter(Boolean);
  const manualSkills = (
    typeof raw["skills"] === "string"
      ? raw["skills"].split(",")
      : Array.isArray(raw["skills"])
        ? (raw["skills"] as string[])
        : []
  )
    .map((s) => String(s).trim())
    .filter(Boolean);
  const manualSummary = typeof raw["cvSummary"] === "string" ? raw["cvSummary"].trim() : "";
  const hasManualData =
    Boolean(manualName) ||
    manualSchools.length > 0 ||
    manualEmployers.length > 0 ||
    manualSkills.length > 0 ||
    manualSummary.length > 0;

  let extractedSkills: string[] = [];
  let extractedSchools: string[] = [];
  let extractedEmployers: string[] = [];
  let extractedSummary = "";
  let extractionSource: "ai_pdf" | "text_fallback" | undefined;
  let modelUsed: string | undefined;
  let cvExtracted = false;
  let cvWarning: string | undefined;
  let needsPaste = false;
  let aiError: string | undefined;

  if (cvPdfBase64) {
    const clientKey = await getClientRateKey(request);
    const pdfLimit = await checkRateLimit({
      namespace: "profile-pdf",
      key: clientKey,
      limit: 12,
      windowSeconds: 3600,
    });
    if (!pdfLimit.allowed) {
      return Response.json(
        {
          ok: false,
          error: "Too many CV uploads from this device. Please try again in an hour.",
        },
        {
          status: 429,
          headers: {
            "cache-control": "no-store",
            "retry-after": String(pdfLimit.retryAfterSeconds),
          },
        },
      );
    }

    const extracted = await extractCvFromBase64({
      base64Data: cvPdfBase64,
      mimeType: cvMimeType,
      ...(cvFileName ? { fileName: cvFileName } : {}),
      ...(deps?.apiKey ? { apiKey: deps.apiKey } : {}),
      ...(deps?.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
    });
    if (!extracted.ok) {
      // Never throw away manually typed schools/employers/skills/summary just because a PDF was unreadable!
      if (!hasManualData) {
        return Response.json(
          {
            ok: false,
            error: extracted.error,
            ...(extracted.needsPaste ? { needsPaste: true } : {}),
            ...(extracted.aiError ? { aiError: extracted.aiError } : {}),
          },
          { status: 400, headers: { "cache-control": "no-store" } },
        );
      }
      cvWarning = extracted.error;
      needsPaste = Boolean(extracted.needsPaste);
      aiError = extracted.aiError;
    } else {
      cvExtracted = true;
      extractedSkills = extracted.skills;
      extractedSchools = extracted.schools;
      extractedEmployers = extracted.employers;
      extractedSummary = extracted.summary;
      extractionSource = extracted.source;
      modelUsed = extracted.modelUsed;
    }
  }

  const combinedSummary = [manualSummary, extractedSummary]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 4000);

  await hydrateVouchStore();

  const saved = upsertSeekerProfile({
    key,
    ...(manualName ? { name: manualName } : {}),
    schools: [...manualSchools, ...extractedSchools],
    employers: [...manualEmployers, ...extractedEmployers],
    skills: [...manualSkills, ...extractedSkills],
    ...(combinedSummary ? { cvSummary: combinedSummary } : {}),
    ...(cvExtracted && cvFileName ? { cvFileName } : {}),
  });

  if (!saved) {
    return Response.json(
      { ok: false, error: "Could not save profile." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  await persistVouchStore();
  const profileToken = await createProfileAccessToken(key);

  return Response.json(
    {
      ok: true,
      saved: true,
      profileToken,
      cvExtracted,
      ...(cvWarning ? { cvWarning } : {}),
      ...(needsPaste ? { needsPaste: true } : {}),
      ...(aiError ? { aiError } : {}),
      ...(extractionSource ? { extractionSource } : {}),
      ...(modelUsed ? { modelUsed } : {}),
      extractedSkills,
      schoolsCount: saved.schools.length,
      employersCount: saved.employers.length,
      skillsCount: saved.skills.length,
      hasCvSummary: Boolean(saved.cvSummary),
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export async function handleProfileDelete(request: Request): Promise<Response> {
  const limited = await enforceProfileRateLimit(request);
  if (limited) return limited;

  const url = new URL(request.url);
  let key = (url.searchParams.get("phone") ?? url.searchParams.get("key") ?? "").trim();
  let bodyRecord: Record<string, unknown> | undefined;
  try {
    const parsed = (await request.json()) as Record<string, unknown>;
    if (parsed && typeof parsed === "object") {
      bodyRecord = parsed;
      if (!key) {
        if (typeof parsed["phone"] === "string") key = parsed["phone"].trim();
        else if (typeof parsed["key"] === "string") key = parsed["key"].trim();
      }
    }
  } catch {
    // No JSON body
  }

  if (!key) {
    return Response.json(
      { ok: false, error: "A phone number or profile key is required to delete your profile." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  // Strict IDOR defense on delete: require valid signed profileToken matching this phone
  const token = extractProfileToken(request, bodyRecord);
  const valid = await hasValidProfileToken(token, key);
  if (!valid) {
    return Response.json(
      {
        ok: false,
        error:
          "A valid profileToken is required to delete this profile. You can also text DELETE directly from your phone.",
      },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }

  await hydrateVouchStore();
  const deleted = deleteSeekerProfile(key);
  await persistVouchStore();

  return Response.json(
    { ok: true, deleted },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/profile")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ request }) => handleProfileGet(request),
      POST: async ({ request }) => handleProfilePost(request),
      DELETE: async ({ request }) => handleProfileDelete(request),
    },
  },
});
