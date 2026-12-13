import { createFileRoute } from "@tanstack/react-router";
import { BadgeCheck } from "lucide-react";
import { PageIntro, SampleBadge } from "@/components/sample-badge";
import { SAMPLE_COMPANIES } from "@/lib/vouch-data";

export const Route = createFileRoute("/companies")({
  head: () => ({
    meta: [
      { title: "Connector companies — Vouch" },
      { name: "description", content: "Companies where Vouch has verified employees ready to refer candidates." },
      { property: "og:title", content: "Connector companies — Vouch" },
      { property: "og:description", content: "See where a Vouch referral is possible before you apply." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Companies,
});

function Companies() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-14">
      <PageIntro eyebrow="Connector companies" title="Where a referral is possible">
        These companies have verified employees on Vouch. Send us a job from this list for the best chance of a match.
      </PageIntro>
      <div className="mt-6"><SampleBadge>Sample companies — real referrers appear from v0.3</SampleBadge></div>
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SAMPLE_COMPANIES.map((c) => (
          <article key={c.name} className="rounded-3xl border bg-card p-6 transition-shadow hover:shadow-soft">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display text-2xl font-semibold">{c.name}</h2>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                <BadgeCheck className="h-3.5 w-3.5" /> {c.verifiedReferrers} verified
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{c.industry} · {c.city}</p>
            <p className="mt-4 text-sm">Referrers studied at <span className="font-medium">{c.sharedSchools.join(", ")}</span></p>
          </article>
        ))}
      </div>
      <p className="mt-10 text-muted-foreground">Don't see your company? Text us the job anyway — we'll let you know if someone from there joins.</p>
    </div>
  );
}
