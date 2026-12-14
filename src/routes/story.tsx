import { createFileRoute, Link } from "@tanstack/react-router";
import { X, Check } from "lucide-react";
import { PageIntro } from "@/components/sample-badge";
import { BEFORE_AFTER, STORY_STATS } from "@/lib/vouch-data";

export const Route = createFileRoute("/story")({
  head: () => ({
    meta: [
      { title: "Behind the build — Vouch" },
      { name: "description", content: "Why getting a job referral is broken for people without connections, and how Vouch fixes it." },
      { property: "og:title", content: "Behind the build — Vouch" },
      { property: "og:description", content: "The network gap, the data behind it, and the before and after." },
      { property: "og:url", content: "https://vouch-entry-arena.lovable.app/story" },
    ],
    links: [{ rel: "canonical", href: "https://vouch-entry-arena.lovable.app/story" }],
  }),
  component: Story,
});

function Story() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-14">
      <PageIntro eyebrow="Behind the build" title="The best jobs go to people who know someone.">
        Vouch is a referral concierge over text. It connects job seekers with verified employees who went to the same school or worked at the same company — so you don't need a network to get referred.
      </PageIntro>

      <section className="mt-14">
        <h2 className="font-display text-3xl font-semibold">The problem, in numbers</h2>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STORY_STATS.map((s) => (
            <div key={s.value} className="rounded-3xl border bg-card p-6">
              <dt className="font-display text-4xl font-semibold text-primary">{s.value}</dt>
              <dd className="mt-2 text-sm text-muted-foreground">{s.label}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">Ranges from widely cited recruiting industry studies; exact figures vary by source and industry.</p>
      </section>

      <section className="mt-14">
        <h2 className="font-display text-3xl font-semibold">Before and after</h2>
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <div className="rounded-3xl border bg-muted p-6">
            <h3 className="text-lg font-semibold">Before: the cold-message grind</h3>
            <ol className="mt-4 space-y-3 text-sm">
              {BEFORE_AFTER.before.map((b) => <li key={b} className="flex gap-2"><X className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{b}</li>)}
            </ol>
          </div>
          <div className="rounded-3xl bg-primary p-6 text-primary-foreground">
            <h3 className="text-lg font-semibold">After: the Vouch way</h3>
            <ol className="mt-4 space-y-3 text-sm">
              {BEFORE_AFTER.after.map((b) => <li key={b} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{b}</li>)}
            </ol>
          </div>
        </div>
      </section>

      <section className="mt-14 grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="font-display text-3xl font-semibold">The network gap</h2>
          <p className="mt-3 text-muted-foreground">First-generation graduates, career changers and people who moved countries often have the skills but not the contacts. Employees, meanwhile, ignore cold messages from strangers. Vouch uses what you already share — a school or a past employer — to turn a stranger into a warm connection.</p>
        </div>
        <div>
          <h2 className="font-display text-3xl font-semibold">How we make money</h2>
          <p className="mt-3 text-muted-foreground">Seekers never pay and insiders are never paid. Companies pay for candidates their own employees vouch for, starting with a $49 Founding Partner Pilot.</p>
          <Link to="/pricing" className="mt-4 inline-block font-medium underline underline-offset-4">See pricing →</Link>
        </div>
      </section>
    </div>
  );
}
