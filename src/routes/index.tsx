import { createFileRoute, Link } from "@tanstack/react-router";
import { MessageCircle, ShieldCheck, Sparkles, Users } from "lucide-react";
import { PhoneFrame, Bubble } from "@/components/phone-chat";
import { SITE, smsStartHref, SAMPLE_COMPANIES, type Turn } from "@/lib/vouch-data";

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

const STEPS = [
  { icon: MessageCircle, title: "Text START", body: "Tell us your name, last school and last employer. No account, no CV needed." },
  { icon: Sparkles, title: "Send a job link", body: "Vouch reads the role and tells you how well you fit — strengths and gaps." },
  { icon: Users, title: "Meet a real connection", body: "We find a verified employee who studied or worked where you did." },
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
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <StartButton big />
            <Link to="/try" className="font-medium underline underline-offset-4">No iPhone? Try it in your browser</Link>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Free, always. Works on iMessage.
            {SITE.linqNumberIsPlaceholder && " Real texting goes live in v0.2."}
          </p>
        </div>
        <PhoneFrame>
          <div className="space-y-2 p-4">
            {DEMO.map((t, i) => <Bubble key={i} turn={t} />)}
          </div>
        </PhoneFrame>
      </section>

      <section className="border-y bg-primary text-primary-foreground">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="font-display text-3xl font-semibold md:text-4xl">How Vouch works</h2>
          <div className="mt-10 grid gap-8 md:grid-cols-4">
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
          {SAMPLE_COMPANIES.map((c) => (
            <span key={c.name} className="rounded-full border bg-card px-5 py-2.5 font-display text-lg">{c.name}</span>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-5 pb-20 md:grid-cols-3">
        {[
          ["Private until YES", "Referrers see a short summary. Your contact details and CV are shared only after they agree."],
          ["Verified people only", "Every referrer confirms their work email before they get a single request."],
          ["Always free", "You never pay for a referral, and we never pay referrers. If anyone asks for money, text REPORT."],
        ].map(([t, b]) => (
          <div key={t} className="rounded-3xl border bg-card p-6">
            <h3 className="font-display text-xl font-semibold">{t}</h3>
            <p className="mt-2 text-muted-foreground">{b}</p>
          </div>
        ))}
        <div className="flex flex-col items-start justify-between gap-4 rounded-3xl bg-secondary p-6 md:col-span-3 md:flex-row md:items-center">
          <p className="font-display text-2xl">Work somewhere great? Help someone from your school get in.</p>
          <Link to="/refer" className="rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground">Become a referrer</Link>
        </div>
      </section>
    </>
  );
}
