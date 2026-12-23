import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { PageIntro } from "@/components/sample-badge";
import { FitReportPreview } from "@/components/fit-report";
import { Faq } from "@/components/faq";
import { useI18n } from "@/lib/i18n";
import { getLocalizedPricing } from "@/lib/i18n-content";
import { PRICING, smsPilotHref } from "@/lib/vouch-data";

export const Route = createFileRoute("/pricing")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Pricing — Vouch" },
      {
        name: "description",
        content:
          "Referrals are always free for job seekers. Companies join the $49 Founding Partner Pilot.",
      },
      { property: "og:title", content: "Pricing — Vouch" },
      {
        property: "og:description",
        content: "Free for seekers. $5 AI Fit Pack. $49 Founding Partner Pilot for companies.",
      },
      { property: "og:url", content: "https://vouch-entry-arena.lovable.app/pricing" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://vouch-entry-arena.lovable.app/pricing" }],
  }),
  component: Pricing,
});

function Pricing() {
  const { locale, t } = useI18n();
  const tiers = getLocalizedPricing(locale, PRICING);
  const pilotCta =
    locale === "pt-BR"
      ? "Participar do piloto — envie PILOT"
      : locale === "es"
        ? "Unirse al piloto — envía PILOT"
        : "Apply for the pilot — text PILOT";
  const startFreeCta =
    locale === "pt-BR" ? "Começar grátis" : locale === "es" ? "Empezar gratis" : "Start free";
  const comingSoonLabel =
    locale === "pt-BR" ? "Em breve" : locale === "es" ? "Próximamente" : "Coming soon";
  return (
    <div className="mx-auto max-w-6xl px-5 py-14">
      <PageIntro eyebrow={t("pricing.eyebrow")} title={t("pricing.title")}>
        {t("pricing.banner")}
      </PageIntro>
      <div className="mt-6 rounded-2xl border-2 border-primary/20 bg-primary/5 px-5 py-3.5 text-sm font-medium text-primary">
        {t("pricing.banner")}
      </div>
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {tiers.map((tier) => (
          <article
            key={tier.name}
            className={`flex flex-col rounded-3xl border p-6 ${tier.highlight ? "border-primary bg-primary text-primary-foreground shadow-soft" : "bg-card"}`}
          >
            <p
              className={`text-sm font-medium ${tier.highlight ? "opacity-80" : "text-muted-foreground"}`}
            >
              {tier.buyer}
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold">{tier.name}</h2>
            <p className="mt-4">
              <span className="font-display text-5xl font-semibold">{tier.price}</span>{" "}
              <span className="text-sm opacity-80">{tier.cadence}</span>
            </p>
            <ul className="mt-6 flex-1 space-y-2 text-sm">
              {tier.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  {f}
                </li>
              ))}
            </ul>
            <p
              className={`mt-6 text-xs ${tier.highlight ? "opacity-80" : "text-muted-foreground"}`}
            >
              {tier.note}
            </p>
            {tier.highlight ? (
              <a
                href={smsPilotHref()}
                className="mt-4 rounded-full bg-accent px-5 py-3 text-center font-semibold text-accent-foreground"
              >
                {pilotCta}
              </a>
            ) : tier.price === "$0" ? (
              <Link
                to="/try"
                className="mt-4 rounded-full border px-5 py-3 text-center font-medium"
              >
                {startFreeCta}
              </Link>
            ) : (
              <span className="mt-4 rounded-full border px-5 py-3 text-center text-sm text-muted-foreground">
                {comingSoonLabel}
              </span>
            )}
          </article>
        ))}
      </div>
      <FitReportPreview />
      <section className="mt-16">
        <h2 className="font-display text-3xl font-semibold">{t("home.faqTitle")}</h2>
        <div className="mt-6 max-w-3xl">
          <Faq groups={["pricing"]} showTitles={false} />
        </div>
        <Link to="/faq" className="mt-4 inline-block font-medium underline underline-offset-4">
          {t("home.faqLink")}
        </Link>
      </section>
    </div>
  );
}
