import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck } from "lucide-react";
import { PageIntro } from "@/components/sample-badge";
import {
  API,
  findRealCompany,
  REAL_COMPANIES,
  SAMPLE_COMPANIES,
  type ConnectorCompany,
} from "@/lib/vouch-data";

export const Route = createFileRoute("/companies")({
  head: () => ({
    meta: [
      { title: "Companies — Vouch" },
      {
        name: "description",
        content: "Companies where Vouch has verified employees ready to refer candidates.",
      },
      { property: "og:title", content: "Companies — Vouch" },
      {
        property: "og:description",
        content: "See where a Vouch referral is possible before you apply.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Companies,
});

async function fetchCompanies(): Promise<{ companies: ConnectorCompany[]; live: boolean }> {
  try {
    const res = await fetch(API.companies);
    if (!res.ok) throw new Error();
    const body = (await res.json()) as { source?: string; companies?: ConnectorCompany[] };
    if (!Array.isArray(body.companies) || body.companies.length === 0) throw new Error();
    return { companies: body.companies, live: body.source === "live" };
  } catch {
    return { companies: SAMPLE_COMPANIES, live: false };
  }
}

type Card = {
  name: string;
  detail: string;
  /** Verified referrers, when the live list reports a count. */
  referrers?: number;
  schools: string[];
  example: boolean;
};

/** One list: real companies first, then labelled examples while there is no live list. */
function buildCards(companies: ConnectorCompany[], live: boolean): Card[] {
  const listed: Card[] = companies.map((c) => {
    const real = live ? findRealCompany(c.name) : undefined;
    return {
      name: c.name,
      detail: real?.industry ?? (live ? c.industry : `${c.industry} · ${c.city}`),
      ...(live ? { referrers: c.verifiedReferrers } : {}),
      schools: c.sharedSchools ?? [],
      example: !live,
    };
  });
  const missingReal: Card[] = REAL_COMPANIES.filter(
    (r) => !live || !companies.some((c) => findRealCompany(c.name)?.name === r.name),
  ).map((r) => ({ name: r.name, detail: r.industry, schools: [], example: false }));
  return [...missingReal, ...listed];
}

function Companies() {
  const { data } = useQuery({ queryKey: ["companies"], queryFn: fetchCompanies });
  const cards = buildCards(data?.companies ?? SAMPLE_COMPANIES, Boolean(data?.live));
  const hasExamples = cards.some((c) => c.example);

  return (
    <div className="mx-auto max-w-6xl px-5 py-14">
      <PageIntro eyebrow="Companies" title="Where a referral is possible">
        A verified employee at these companies can refer you. Send us a job from this list for the
        best chance of a match.
      </PageIntro>
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <article key={c.name} className="rounded-3xl border bg-card p-6">
            <h2 className="font-display text-2xl font-semibold">{c.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{c.detail}</p>
            {c.example ? (
              <p className="mt-4 inline-block rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                Example
              </p>
            ) : (
              <p className="mt-4 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                <BadgeCheck className="h-3.5 w-3.5 shrink-0" />
                {c.referrers && c.referrers > 1
                  ? `${c.referrers} verified referrers`
                  : "Verified referrer"}
              </p>
            )}
            {c.schools.length > 0 && (
              <p className="mt-3 text-sm">
                Studied at <span className="font-medium">{c.schools.join(", ")}</span>
              </p>
            )}
          </article>
        ))}
      </div>
      {hasExamples && (
        <p className="mt-5 text-sm text-muted-foreground">
          Companies marked Example are demo data, not real referrers.
        </p>
      )}
      <p className="mt-10 text-muted-foreground">
        Don't see your company? Text us the job anyway — we'll let you know if someone from there
        joins.
      </p>
      <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-3xl bg-secondary p-6 md:flex-row md:items-center">
        <p className="font-display text-2xl">Hiring? Let your own employees vouch for candidates.</p>
        <Link
          to="/pricing"
          className="shrink-0 rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground"
        >
          See pricing
        </Link>
      </div>
    </div>
  );
}
