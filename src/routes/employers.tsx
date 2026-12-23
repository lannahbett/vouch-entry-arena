import { createFileRoute, Link } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";
import { PageIntro } from "@/components/sample-badge";
import { VouchedCandidate } from "@/components/vouched-candidate";
import { useI18n } from "@/lib/i18n";
import { SITE, WALKTHROUGH, smsPilotHref } from "@/lib/vouch-data";

export const Route = createFileRoute("/employers")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "For employers — Vouch" },
      {
        name: "description",
        content:
          "Hire candidates your own employees already vouch for. Join the Vouch Founding Partner Pilot.",
      },
      { property: "og:title", content: "For employers — Vouch" },
      {
        property: "og:description",
        content: "Candidates your own team vouches for, instead of a pile of cold applications.",
      },
      { property: "og:url", content: "https://vouch-entry-arena.lovable.app/employers" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://vouch-entry-arena.lovable.app/employers" }],
  }),
  component: Employers,
});

function Employers() {
  const { t } = useI18n();
  const steps = WALKTHROUGH.find((tr) => tr.id === "employer")?.steps ?? [];
  return (
    <div className="mx-auto max-w-6xl px-5 py-14">
      <PageIntro eyebrow={t("employers.eyebrow")} title={t("employers.title")}>
        {t("employers.subtitle")}
      </PageIntro>
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <a
          href={smsPilotHref()}
          className="inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 font-semibold text-accent-foreground shadow-soft"
        >
          <MessageCircle className="h-5 w-5" aria-hidden="true" /> {t("employers.ctaPilot")}
        </a>
        <Link to="/pricing" className="font-medium underline underline-offset-4">
          See what the pilot costs →
        </Link>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        On a computer? Text PILOT to {SITE.linqNumberDisplay}.
      </p>

      <section className="mt-16">
        <h2 className="font-display text-3xl font-semibold md:text-4xl">How it works</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="rounded-3xl border bg-card p-6">
              <span className="font-display text-4xl font-semibold text-accent">{i + 1}</span>
              <h3 className="mt-2 text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-16 grid items-start gap-8 md:grid-cols-2">
        <div>
          <h2 className="font-display text-3xl font-semibold md:text-4xl">What you receive</h2>
          <p className="mt-3 text-muted-foreground">
            A short summary for each candidate: the role, how well they fit, and who on your team
            vouched for them.
          </p>
          <Link
            to="/refer"
            className="mt-6 inline-block rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground"
          >
            Invite your team to refer
          </Link>
        </div>
        <VouchedCandidate />
      </section>
    </div>
  );
}
