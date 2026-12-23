import { createFileRoute } from "@tanstack/react-router";
import { createShareableFitCard } from "@/lib/fit-cards";
import type { StructuredFitReport } from "@/lib/fit-engine";
import type { writePersistentJson } from "@/lib/persistent-store";

export async function handleFitCardsPost(
  request: Request,
  deps?: { writeJson?: typeof writePersistentJson; nowMs?: number },
): Promise<Response> {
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
  const rawReport =
    raw["fitReport"] && typeof raw["fitReport"] === "object"
      ? (raw["fitReport"] as Record<string, unknown>)
      : raw;

  const role = typeof rawReport["role"] === "string" ? rawReport["role"].trim() : "";
  const company = typeof rawReport["company"] === "string" ? rawReport["company"].trim() : "";
  if (!role || !company) {
    return Response.json(
      { ok: false, error: "role and company are required to create a shareable Fit Card." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const scoreVal = rawReport["score"];
  const score = typeof scoreVal === "number" && Number.isFinite(scoreVal) ? scoreVal : null;
  const sourceVal = rawReport["source"];
  const source: StructuredFitReport["source"] =
    sourceVal === "ai" || sourceVal === "skills_analysis" ? sourceVal : "needs_skills";

  const strengths = Array.isArray(rawReport["strengths"])
    ? (rawReport["strengths"] as { title: string; detail: string }[])
    : [];
  const improvements = Array.isArray(rawReport["improvements"])
    ? (rawReport["improvements"] as { title: string; detail: string }[])
    : [];
  const rawSuggestion =
    rawReport["cvSuggestion"] && typeof rawReport["cvSuggestion"] === "object"
      ? (rawReport["cvSuggestion"] as Record<string, unknown>)
      : {};

  const report = {
    role,
    company,
    score,
    source,
    strengths,
    improvements,
    cvSuggestion: {
      before: typeof rawSuggestion["before"] === "string" ? rawSuggestion["before"] : "",
      after: typeof rawSuggestion["after"] === "string" ? rawSuggestion["after"] : "",
      action: typeof rawSuggestion["action"] === "string" ? rawSuggestion["action"] : "",
    },
  };

  const skills = Array.isArray(raw["skills"])
    ? raw["skills"].filter((s): s is string => typeof s === "string")
    : [];

  const created = await createShareableFitCard(
    {
      report,
      ...(typeof raw["school"] === "string" ? { school: raw["school"] } : {}),
      ...(typeof raw["employer"] === "string" ? { employer: raw["employer"] } : {}),
      ...(typeof raw["seekerName"] === "string" ? { seekerNameToScrub: raw["seekerName"] } : {}),
      skills,
    },
    deps,
  );

  return Response.json(
    {
      ok: true,
      id: created.card.id,
      shareUrl: created.shareUrl,
      card: created.card,
      privacyNotice:
        "Zero personal contact details stored. Insiders can FLAG to Talent Sourcing with zero personal endorsement or YES to refer through their company's official portal.",
    },
    { status: 201, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/fit-cards/")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => handleFitCardsPost(request),
    },
  },
});
