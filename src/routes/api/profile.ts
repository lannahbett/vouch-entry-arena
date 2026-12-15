import { createFileRoute } from "@tanstack/react-router";
import {
  deleteSeekerProfile,
  getProEntitlement,
  getSeekerProfile,
  hydrateVouchStore,
  persistVouchStore,
  upsertSeekerProfile,
} from "@/lib/vouch-store";

export async function handleProfileGet(request: Request): Promise<Response> {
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
  const pro = getProEntitlement(key);

  if (!profile) {
    return Response.json(
      { ok: true, found: false, pro },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  return Response.json(
    {
      ok: true,
      found: true,
      profile: {
        schools: profile.schools,
        employers: profile.employers,
        skills: profile.skills,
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

export async function handleProfilePost(request: Request): Promise<Response> {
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

  await hydrateVouchStore();

  const saved = upsertSeekerProfile({
    key,
    ...(typeof raw["name"] === "string" ? { name: raw["name"] } : {}),
    ...(typeof raw["schools"] === "string" || Array.isArray(raw["schools"])
      ? { schools: raw["schools"] as string | string[] }
      : {}),
    ...(typeof raw["employers"] === "string" || Array.isArray(raw["employers"])
      ? { employers: raw["employers"] as string | string[] }
      : {}),
    ...(typeof raw["skills"] === "string" || Array.isArray(raw["skills"])
      ? { skills: raw["skills"] as string | string[] }
      : {}),
    ...(typeof raw["cvSummary"] === "string" ? { cvSummary: raw["cvSummary"] } : {}),
    ...(typeof raw["cvFileName"] === "string" ? { cvFileName: raw["cvFileName"] } : {}),
  });

  if (!saved) {
    return Response.json(
      { ok: false, error: "Could not save profile." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  await persistVouchStore();

  return Response.json(
    {
      ok: true,
      saved: true,
      schoolsCount: saved.schools.length,
      employersCount: saved.employers.length,
      skillsCount: saved.skills.length,
      hasCvSummary: Boolean(saved.cvSummary),
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export async function handleProfileDelete(request: Request): Promise<Response> {
  const url = new URL(request.url);
  let key = (url.searchParams.get("phone") ?? url.searchParams.get("key") ?? "").trim();
  if (!key) {
    try {
      const body = (await request.json()) as Record<string, unknown>;
      if (typeof body["phone"] === "string") key = body["phone"].trim();
      else if (typeof body["key"] === "string") key = body["key"].trim();
    } catch {
      // No JSON body
    }
  }

  if (!key) {
    return Response.json(
      { ok: false, error: "A phone number or profile key is required to delete your profile." },
      { status: 400, headers: { "cache-control": "no-store" } },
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
  server: {
    handlers: {
      GET: async ({ request }) => handleProfileGet(request),
      POST: async ({ request }) => handleProfilePost(request),
      DELETE: async ({ request }) => handleProfileDelete(request),
    },
  },
});
