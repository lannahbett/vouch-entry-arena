import { createFileRoute } from "@tanstack/react-router";
import { PageIntro } from "@/components/sample-badge";
import { CHANGELOG } from "@/lib/vouch-data";

export const Route = createFileRoute("/changelog")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Changelog — Vouch" },
      { name: "description", content: "Every Vouch release during Merry Shipmas 2026, day by day." },
      { property: "og:title", content: "Vouch changelog" },
      { property: "og:description", content: "What shipped in each Vouch version." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Changelog,
});

function Changelog() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-14">
      <PageIntro eyebrow="Changelog" title="Shipping every day">A new version of Vouch, every day of Merry Shipmas.</PageIntro>
      <ol className="mt-12 space-y-10 border-l-2 border-primary/20 pl-8">
        {CHANGELOG.map((e) => (
          <li key={e.version} className="relative">
            <span className="absolute -left-[41px] top-1 h-4 w-4 rounded-full border-4 border-background bg-accent" />
            <p className="text-sm text-muted-foreground">{e.date}</p>
            <h2 className="mt-1 font-display text-2xl font-semibold">{e.version} — "{e.title}"</h2>
            {e.fromFeedback && <span className="mt-2 inline-block rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-medium text-accent">From feedback</span>}
            <ul className="mt-3 list-disc space-y-1 pl-5 text-muted-foreground">
              {e.items.map((i) => <li key={i}>{i}</li>)}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
