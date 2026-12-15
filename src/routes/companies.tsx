import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck } from "lucide-react";
import { ConnectorBadge } from "@/components/connector-badge";
import { PageIntro, SampleBadge } from "@/components/sample-badge";
import {
  API,
  EMPLOYER_MODEL,
  isFoundingConnector,
  REAL_COMPANIES,
  SAMPLE_COMPANIES,
  type ConnectorCompany,
} from "@/lib/vouch-data";

export const Route = createFileRoute("/companies")({
  head: () => ({
    meta: [
      { title: "Connector companies — Vouch" },
      {
        name: "description",
        content: "Companies where Vouch has verified employees ready to refer candidates.",
      },
      { property: "og:title", content: "Connector companies — Vouch" },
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

function Companies() {
  const { data } = useQuery({ queryKey: ["companies"], queryFn: fetchCompanies });
  const companies = data?.companies ?? SAMPLE_COMPANIES;
  const isLive = Boolean(data?.live);
  // Real sign-ups that the live list doesn't already show.
  const realCompanies = REAL_COMPANIES.filter(
    (r) =>
      !isLive ||
      !companies.some((c) =>
        [r.name, ...(r.aliases ?? [])].some((n) => n.toLowerCase() === c.name.toLowerCase()),
      ),
  );

  return (
    <div className="mx-auto max-w-6xl px-5 py-14">
      <PageIntro eyebrow="Connector companies" title="Where a referral is possible">
        These companies have verified employees on Vouch. Send us a job from this list for the best
        chance of a match.
      </PageIntro>
      {realCompanies.length > 0 && (
        <section className="mt-8">
          <h2 className="font-display text-2xl font-semibold">Real referrers on Vouch</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            A real employee at each of these companies has signed up to refer.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {realCompanies.map((c) => (
              <article key={c.name} className="rounded-3xl border-2 border-primary/30 bg-card p-6">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-2xl font-semibold">{c.name}</h3>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
                    <BadgeCheck className="h-3.5 w-3.5" /> Real referrer
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{c.industry}</p>
                <div className="mt-4"><ConnectorBadge founding /></div>
              </article>
            ))}
          </div>
        </section>
      )}
      <div className="mt-10">
        {isLive ? (
          <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" /> Live verified referrers
          </span>
        ) : (
          <SampleBadge>Sample companies — real referrers appear as employees verify</SampleBadge>
        )}
      </div>
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {companies.map((c) => (
          <article
            key={c.name}
            className="rounded-3xl border bg-card p-6 transition-shadow hover:shadow-soft"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display text-2xl font-semibold">{c.name}</h2>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                <BadgeCheck className="h-3.5 w-3.5" /> {c.verifiedReferrers} verified
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {c.industry} · {c.city}
            </p>
            <div className="mt-4"><ConnectorBadge founding={isLive && isFoundingConnector(c.name)} sample={!isLive} /></div>
            <p
              className={`mt-3 inline-block rounded-full px-2.5 py-1 text-xs font-medium ${c.status === "active" ? "bg-accent/10 text-accent" : "bg-muted text-muted-foreground"}`}
            >
              {c.status === "active" ? "Alumni connector active" : "Accepting new referrers"}
            </p>
            {c.sharedSchools.length > 0 && (
              <p className="mt-3 text-sm">
                Referrers studied at{" "}
                <span className="font-medium">{c.sharedSchools.join(", ")}</span>
              </p>
            )}
          </article>
        ))}
      </div>
      <p className="mt-5 text-xs text-muted-foreground">Founding Connector recognises our first real referrer sign-ups at Eaton and BT. It is not an employer endorsement, paid partnership or response-time rating.</p>
      <section
        id="employers"
        className="mt-16 scroll-mt-24 rounded-3xl bg-primary p-8 text-primary-foreground md:p-10"
      >
        <h2 className="font-display text-3xl font-semibold md:text-4xl">
          For employers: how Vouch makes money
        </h2>
        <p className="mt-3 max-w-2xl opacity-80">
          Referrals stay free for job seekers and insiders are never paid bounties, so it fits every
          company's HR rules. Employers pay for the warm, pre-screened pipeline.
        </p>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {EMPLOYER_MODEL.map((m) => (
            <div key={m.title}>
              <h3 className="text-lg font-semibold">{m.title}</h3>
              <p className="mt-1 text-sm opacity-80">{m.body}</p>
            </div>
          ))}
        </div>
        <Link
          to="/refer"
          className="mt-8 inline-block rounded-full bg-accent px-6 py-3 font-semibold text-accent-foreground"
        >
          Bring your team to Vouch
        </Link>
      </section>
      <p className="mt-10 text-muted-foreground">
        Don't see your company? Text us the job anyway — we'll let you know if someone from there
        joins.
      </p>
    </div>
  );
}
