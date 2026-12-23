import { createFileRoute } from "@tanstack/react-router";
import { SAMPLE_COMPANIES } from "@/lib/vouch-data";
import { getVerifiedConnectorCompanies, hydrateVouchStore } from "@/lib/vouch-store";

export async function handleCompaniesGet(): Promise<Response> {
  await hydrateVouchStore();
  const verified = getVerifiedConnectorCompanies();
  const hasLive = verified.length > 0;
  return Response.json(
    {
      ok: true,
      source: hasLive ? "live" : "sample",
      verifiedCompanyCount: verified.length,
      companies: hasLive ? verified : SAMPLE_COMPANIES,
      sampleCompanies: SAMPLE_COMPANIES,
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/companies")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => handleCompaniesGet(),
    },
  },
});
