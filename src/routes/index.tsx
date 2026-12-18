import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeCheck, MessageCircle } from "lucide-react";
import { PhoneFrame, Bubble } from "@/components/phone-chat";
import { ScanToText } from "@/components/scan-to-text";
import { GuidedWalkthrough } from "@/components/guided-walkthrough";
import { LiveActivityStrip } from "@/components/live-activity-strip";
import { TrustPromises } from "@/components/trust-promises";
import { Faq } from "@/components/faq";
import { useI18n } from "@/lib/i18n";
import {
  SITE,
  smsStartHref,
  SAMPLE_COMPANIES,
  REAL_COMPANIES,
  PROBLEM_STATS,
  type Turn,
} from "@/lib/vouch-data";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Vouch — Get referred by text" },
      {
        name: "description",
        content:
          "Text Vouch a job link. We find a verified employee who shares your school or employer and ask them to refer you.",
      },
      { property: "og:title", content: "Vouch — Get referred by text" },
      {
        property: "og:description",
        content: "No connections? Three texts later, someone agrees to refer you.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const DEMO: Turn[] = [
  { from: "seeker", text: "https://careers.acme.com/jobs/123" },
  {
    from: "vouch",
    text: "Product Designer at Acme.\nYour estimated fit: 82%\n\nWe found a verified Acme employee who also studied at LUMS. Reply ASK to request a referral.",
  },
  { from: "seeker", text: "ASK" },
  { from: "vouch", text: "Great news! 🎉 Your Acme connection has agreed to refer you." },
];

function StartButton({ big, label }: { big?: boolean; label: string }) {
  return (
    <a
      href={smsStartHref()}
      className={`inline-flex items-center gap-2 rounded-full bg-accent font-semibold text-accent-foreground shadow-soft transition-transform hover:-translate-y-0.5 ${big ? "px-8 py-4 text-lg" : "px-6 py-3"}`}
    >
      <MessageCircle className="h-5 w-5" /> {label}
    </a>
  );
}

function Index() {
  const { t } = useI18n();
  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:grid-cols-[1.1fr_1fr] md:py-24">
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-accent">
            {t("home.eyebrow")}
          </p>
          <h1 className="mt-4 font-display text-5xl font-semibold leading-[1.05] tracking-tight md:text-7xl">
            {t("home.heroStart")} <em className="text-primary">{t("home.heroEmphasis")}</em>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">{t("home.heroSubtitle")}</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <StartButton big label={t("home.ctaStart")} />
            <Link
              to="/try"
              className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-primary/20 bg-card px-5 py-4 text-base font-semibold text-foreground shadow-xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
            >
              {t("home.ctaBrowser")} <span aria-hidden="true">→</span>
            </Link>
            <a
              href="#tour"
              className="inline-flex items-center px-2 py-4 text-base font-medium underline underline-offset-4 hover:text-primary"
            >
              {t("home.ctaPath")}
            </a>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            {t("home.freeNote")}
            {SITE.linqNumberIsPlaceholder && " Real texting goes live in v0.2."}
          </p>
          <ScanToText className="mt-6 hidden max-w-md md:flex" />
        </div>
        <PhoneFrame>
          <div className="space-y-2 p-4">
            {DEMO.map((t, i) => (
              <Bubble key={i} turn={t} />
            ))}
          </div>
        </PhoneFrame>
      </section>

      <div id="tour" className="mx-auto max-w-6xl scroll-mt-24 px-5 pb-16">
        <GuidedWalkthrough />
      </div>

      <div className="mx-auto max-w-6xl px-5 pb-16">
        <LiveActivityStrip />
      </div>

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <h2 className="font-display text-3xl font-semibold md:text-4xl">{t("home.whyTitle")}</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">{t("home.whySubtitle")}</p>
        <dl className="mt-8 grid gap-4 md:grid-cols-3">
          {PROBLEM_STATS.map((s) => (
            <div key={s.value} className="rounded-3xl border bg-card p-6">
              <dt className="font-display text-5xl font-semibold text-primary">{s.value}</dt>
              <dd className="mt-2 text-sm text-muted-foreground">{s.label}</dd>
            </div>
          ))}
        </dl>
        <Link to="/story" className="mt-4 inline-block font-medium underline underline-offset-4">
          {t("home.whyLink")}
        </Link>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold md:text-4xl">
              {t("home.whereTitle")}
            </h2>
            <p className="mt-2 text-muted-foreground">{t("home.whereSubtitle")}</p>
          </div>
          <Link to="/companies" className="font-medium underline underline-offset-4">
            {t("home.whereLink")}
          </Link>
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          {REAL_COMPANIES.map((c) => (
            <span
              key={c.name}
              className="inline-flex items-center gap-2 rounded-full border-2 border-primary/30 bg-card px-5 py-2.5 font-display text-lg"
            >
              <BadgeCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              {c.name}
            </span>
          ))}
          {SAMPLE_COMPANIES.map((c) => (
            <span
              key={c.name}
              className="inline-flex items-center gap-2 rounded-full border bg-card px-5 py-2.5 font-display text-lg text-muted-foreground"
            >
              {c.name}
              <span className="font-sans text-xs">example</span>
            </span>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted-foreground">{t("home.whereFootnote")}</p>
      </section>

      <section className="mx-auto max-w-3xl px-5 pb-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-3xl font-semibold md:text-4xl">{t("home.faqTitle")}</h2>
          <Link to="/faq" className="font-medium underline underline-offset-4">
            {t("home.faqLink")}
          </Link>
        </div>
        <div className="mt-6">
          <Faq groups={["basics"]} showTitles={false} />
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-5 pb-20 md:grid-cols-3">
        <div className="md:col-span-3">
          <h2 className="font-display text-3xl font-semibold md:text-4xl">
            {t("home.trustTitle")}
          </h2>
          <TrustPromises className="mt-8" />
        </div>
        <div className="flex flex-col items-start justify-between gap-4 rounded-3xl bg-secondary p-6 md:col-span-3 md:flex-row md:items-center">
          <p className="font-display text-2xl">{t("home.insiderBanner")}</p>
          <Link
            to="/refer"
            className="rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground"
          >
            {t("home.insiderCta")}
          </Link>
        </div>
      </section>
    </>
  );
}
