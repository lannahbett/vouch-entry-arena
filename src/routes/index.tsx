import { createFileRoute, Link } from "@tanstack/react-router";
import { MessageCircle, ShieldCheck, Sparkles, Users } from "lucide-react";
import { PhoneFrame, Bubble } from "@/components/phone-chat";
import { ScanToText } from "@/components/scan-to-text";
import { GuidedWalkthrough } from "@/components/guided-walkthrough";
import { TrustPromises } from "@/components/trust-promises";
import { Faq } from "@/components/faq";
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
      { name: "description", content: "Text Vouch a job link. We find a verified employee who shares your school or employer and ask them to refer you." },
      { property: "og:title", content: "Vouch — Get referred by text" },
      { property: "og:description", content: "No connections? Three texts later, someone agrees to refer you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const DEMO: Turn[] = [
  { from: "seeker", text: "https://careers.acme.com/jobs/123" },
  { from: "vouch", text: "Product Designer at Acme.\nYour estimated fit: 82%\n\nWe found a verified Acme employee who also studied at LUMS. Reply ASK to request a referral." },
  { from: "seeker", text: "ASK" },
  { from: "vouch", text: "Great news! 🎉 Your Acme connection has agreed to refer you." },
];

const JOURNEY = [
  { title: `Text START to ${SITE.linqNumberDisplay}`, body: "No app, no account. Just a text.", sample: { from: "seeker", text: "START" } },
  { title: "Answer 3 quick texts", body: "Your name, last school and most recent employer.", sample: { from: "seeker", text: "Sara, LUMS, Careem" } },
  { title: "Paste a job link", body: "We read the role and match you with an insider.", sample: { from: "seeker", text: "https://careers.acme.com/jobs/123" } },
] satisfies { title: string; body: string; sample: Turn }[];

const STEPS = [
  { icon: Sparkles, title: "We check your fit", body: "Vouch tells you how well you match the role — strengths and gaps." },
  { icon: Users, title: "We find a real connection", body: "A verified employee who studied or worked where you did." },
  { icon: ShieldCheck, title: "They reply YES", body: "Only then do they see your details and CV. You get a text the moment it happens." },
];

function StartButton({ big }: { big?: boolean }) {
  return (
    <a
      href={smsStartHref()}
      className={`inline-flex items-center gap-2 rounded-full bg-accent font-semibold text-accent-foreground shadow-soft transition-transform hover:-translate-y-0.5 ${big ? "px-8 py-4 text-lg" : "px-6 py-3"}`}
    >
      <MessageCircle className="h-5 w-5" /> Text START
    </a>
  );
}

function Index() {
  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:grid-cols-[1.1fr_1fr] md:py-24">
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-accent">Job referrals, by text</p>
          <h1 className="mt-4 font-display text-5xl font-semibold leading-[1.05] tracking-tight md:text-7xl">
            You don't need to know someone. <em className="text-primary">We'll vouch.</em>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            Text Vouch a job link. We find a verified employee who shares your school or past employer and ask them to refer you — in about three texts.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <StartButton big />
            <Link to="/try" className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-primary/20 bg-card px-5 py-4 text-base font-semibold text-foreground shadow-xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
              Try in your browser <span aria-hidden="true">→</span>
            </Link>
            <a href="#tour" className="inline-flex items-center px-2 py-4 text-base font-medium underline underline-offset-4 hover:text-primary">
              New here? Take the guided tour ↓
            </a>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Free, always. Works on iMessage. No iPhone? Try the browser simulation.
            {SITE.linqNumberIsPlaceholder && " Real texting goes live in v0.2."}
          </p>
          <ScanToText className="mt-6 hidden max-w-md md:flex" />
        </div>
        <PhoneFrame>
          <div className="space-y-2 p-4">
            {DEMO.map((t, i) => <Bubble key={i} turn={t} />)}
          </div>
        </PhoneFrame>
      </section>

      <div id="tour" className="mx-auto max-w-6xl scroll-mt-24 px-5 pb-16"><GuidedWalkthrough /></div>

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <h2 className="font-display text-3xl font-semibold md:text-4xl">Why referrals matter</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">Most applications never reach a person. A referral does — but only if you already know someone. Vouch closes that network gap.</p>
        <dl className="mt-8 grid gap-4 md:grid-cols-3">
          {PROBLEM_STATS.map((s) => (
            <div key={s.value} className="rounded-3xl border bg-card p-6">
              <dt className="font-display text-5xl font-semibold text-primary">{s.value}</dt>
              <dd className="mt-2 text-sm text-muted-foreground">{s.label}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">Free referral policy:</span> job seekers never pay and insiders are never paid. Employers pay for qualified candidates — <Link to="/pricing" className="underline underline-offset-4">see pricing</Link> or <Link to="/story" className="underline underline-offset-4">why we built Vouch</Link>.
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <h2 className="font-display text-3xl font-semibold md:text-4xl">Get started in 3 texts</h2>
        <ol className="mt-8 grid gap-6 md:grid-cols-3">
          {JOURNEY.map((j, i) => (
            <li key={j.title} className="rounded-3xl border bg-card p-6">
              <span className="font-display text-4xl text-accent">{i + 1}</span>
              <h3 className="mt-2 text-lg font-semibold">{j.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{j.body}</p>
              <div className="mt-4"><Bubble turn={j.sample} /></div>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y bg-primary text-primary-foreground">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="font-display text-3xl font-semibold md:text-4xl">What happens next</h2>
          <div className="mt-10 grid gap-8 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <div key={s.title}>
                <div className="flex items-center gap-3">
                  <span className="font-display text-4xl text-accent">{i + 1}</span>
                  <s.icon className="h-5 w-5 opacity-80" />
                </div>
                <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm opacity-80">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold md:text-4xl">Where we can refer you</h2>
            <p className="mt-2 text-muted-foreground">Jobs at connector companies have the best chance of a match.</p>
          </div>
          <Link to="/companies" className="font-medium underline underline-offset-4">See all companies →</Link>
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          {REAL_COMPANIES.map((c) => (
            <span
              key={c.name}
              className="inline-flex items-center gap-2 rounded-full border-2 border-primary/30 bg-card px-5 py-2.5 font-display text-lg"
            >
              {c.name}
              <span className="rounded-full bg-primary px-2 py-0.5 font-sans text-xs font-medium text-primary-foreground">
                Real referrer
              </span>
            </span>
          ))}
          {SAMPLE_COMPANIES.map((c) => (
            <span key={c.name} className="rounded-full border bg-card px-5 py-2.5 font-display text-lg">{c.name}</span>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          Companies without a tag are samples for the demo.
        </p>
      </section>

      <section className="mx-auto max-w-3xl px-5 pb-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-3xl font-semibold md:text-4xl">Common questions</h2>
          <Link to="/faq" className="font-medium underline underline-offset-4">
            All questions →
          </Link>
        </div>
        <div className="mt-6">
          <Faq groups={["basics"]} showTitles={false} />
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-5 pb-20 md:grid-cols-3">
        <div className="md:col-span-3">
          <h2 className="font-display text-3xl font-semibold md:text-4xl">Trust &amp; safety</h2>
          <TrustPromises className="mt-8" />
        </div>
        <div className="flex flex-col items-start justify-between gap-4 rounded-3xl bg-secondary p-6 md:col-span-3 md:flex-row md:items-center">
          <p className="font-display text-2xl">Work somewhere great? Help someone from your school get in.</p>
          <Link to="/refer" className="rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground">Become a referrer</Link>
        </div>
      </section>
    </>
  );
}
