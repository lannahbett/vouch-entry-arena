import { createFileRoute, Link } from "@tanstack/react-router";
import { PageIntro } from "@/components/sample-badge";
import { Faq } from "@/components/faq";

export const Route = createFileRoute("/faq")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Questions and answers — Vouch" },
      {
        name: "description",
        content:
          "How Vouch works, why referrers verify a work email, what candidates and referrers can see, and what it costs.",
      },
      { property: "og:title", content: "Questions and answers — Vouch" },
      {
        property: "og:description",
        content: "Straight answers about referrals by text, work email privacy and pricing.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://vouch-entry-arena.lovable.app/faq" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://vouch-entry-arena.lovable.app/faq" }],
  }),
  component: FaqPage,
});

function FaqPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-14">
      <PageIntro eyebrow="FAQ" title="Questions people ask us">
        Short, straight answers. If yours is missing, text it to us.
      </PageIntro>
      <div className="mt-10">
        <Faq />
      </div>
      <div className="mt-12 flex flex-wrap gap-3">
        <Link
          to="/try"
          className="rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground"
        >
          Try it in your browser
        </Link>
        <Link to="/refer" className="rounded-full border-2 border-primary/20 px-6 py-3 font-medium">
          Become a referrer
        </Link>
      </div>
    </div>
  );
}
