import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, Flag, ShieldCheck, Sparkles } from "lucide-react";
import type { ShareableFitCard } from "@/lib/fit-cards";
import { API } from "@/lib/vouch-data";

export const Route = createFileRoute("/card/$id")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Anonymized Fit Card — Vouch" },
      {
        name: "description",
        content:
          "Review a pre-screened, anonymized candidate Fit Card on Vouch — forward to Talent Sourcing (FLAG) with zero endorsement or refer via your company's official portal.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: FitCardPage,
});

function FitCardPage() {
  const { id } = Route.useParams();
  const [card, setCard] = useState<ShareableFitCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionResult, setActionResult] = useState("");
  const [lastAction, setLastAction] = useState<"FLAG" | "YES" | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    fetch(`${API.fitCards}/${encodeURIComponent(id)}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          ok?: boolean;
          card?: ShareableFitCard;
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !data.ok || !data.card) {
          setError(data.error ?? "This Fit Card link was not found or has expired.");
          return;
        }
        setCard(data.card);
      })
      .catch(() => {
        if (active) setError("Could not load this Fit Card. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  async function handleAction(action: "FLAG" | "YES") {
    if (!card || submitting) return;
    setSubmitting(true);
    setActionResult("");
    setError("");
    try {
      const res = await fetch(`${API.fitCards}/${encodeURIComponent(card.id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        card?: ShareableFitCard;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not record your response.");
        return;
      }
      if (data.card) setCard(data.card);
      setLastAction(action);
      setCopiedLink(false);
      setActionResult(data.message ?? "Recorded.");
    } catch {
      setError("Network error while sending your response.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-5 py-14">
      <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Anonymized Fit Card · Zero
        personal contact details
      </div>

      {loading && (
        <div className="mt-8 rounded-3xl border bg-card p-8 text-sm text-muted-foreground">
          Loading candidate Fit Card…
        </div>
      )}

      {!loading && error && !card && (
        <div className="mt-8 rounded-3xl border bg-card p-8">
          <h1 className="font-display text-2xl font-semibold">Fit Card unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">{error}</p>
          <Link
            to="/try"
            className="mt-6 inline-block rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"
          >
            Try Vouch →
          </Link>
        </div>
      )}

      {!loading && card && (
        <article className="mt-6 rounded-3xl border-2 border-primary/25 bg-card p-6 shadow-soft sm:p-8">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-accent">
                Pre-screened candidate summary
              </p>
              <h1 className="mt-1 font-display text-2xl font-semibold sm:text-3xl">
                {card.role} at {card.company}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">{card.sharedBackground}</p>
            </div>
            <div className="rounded-2xl bg-secondary px-5 py-3 text-center">
              <p className="font-display text-3xl font-semibold">
                {card.score !== null ? `${card.score}%` : "—"}
              </p>
              <p className="text-xs text-muted-foreground">Estimated CV fit</p>
            </div>
          </div>

          {card.skills.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {card.skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-full border bg-secondary px-3 py-1 text-xs font-medium"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}

          <div className="mt-7 grid gap-6 md:grid-cols-2">
            <div>
              <h2 className="flex items-center gap-2 font-semibold">
                <Check className="h-4 w-4 text-primary" /> Key strengths
              </h2>
              <ul className="mt-3 space-y-3">
                {card.strengths.map((s) => (
                  <li key={s.title}>
                    <p className="text-sm font-medium">{s.title}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{s.detail}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="flex items-center gap-2 font-semibold">
                <Sparkles className="h-4 w-4 text-accent" /> Areas to verify in interview
              </h2>
              <ul className="mt-3 space-y-3">
                {card.improvements.map((i) => (
                  <li key={i.title}>
                    <p className="text-sm font-medium">{i.title}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{i.detail}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-8 rounded-2xl border bg-secondary/70 p-5">
            <h2 className="font-display text-lg font-semibold">
              Work at {card.company}? Choose a corporate-policy-safe action:
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              100% HR-compliant: you never have to personally vouch for someone you don't know.
              Employees keep 100% of their company's official referral bonus via their own portal;
              HR &amp; Talent Sourcers can use Talent Sourcing mode instead.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleAction("FLAG")}
                className="inline-flex items-center gap-2 rounded-full border-2 border-primary/30 bg-card px-5 py-2.5 text-sm font-semibold hover:bg-muted disabled:opacity-50"
              >
                <Flag className="h-4 w-4 text-accent" aria-hidden="true" />
                FLAG — Pass to Talent Sourcing (no personal endorsement)
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleAction("YES")}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                YES — Refer via {card.company}'s official portal
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-3 text-sm font-medium text-destructive">
                {error}
              </p>
            )}
            {actionResult && (
              <div className="mt-4 space-y-3 rounded-2xl bg-primary/10 px-4 py-3 text-sm font-medium text-primary">
                <p>{actionResult}</p>
                {lastAction === "FLAG" && (
                  <button
                    type="button"
                    onClick={() => {
                      const shareLink =
                        typeof window !== "undefined"
                          ? window.location.href
                          : `https://vouch-entry-arena.lovable.app/card/${card.id}`;
                      void navigator.clipboard?.writeText(shareLink);
                      setCopiedLink(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground"
                  >
                    {copiedLink
                      ? "Copied link for your Talent Sourcer!"
                      : "Copy anonymized link for Talent Sourcer"}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-5 text-xs text-muted-foreground">
            <span>
              Interested in receiving max 1–2 pre-vetted matches/month by text?{" "}
              <Link to="/refer" className="font-semibold text-primary underline">
                Join as a verified insider →
              </Link>
            </span>
            <span>
              In-house Talent Sourcer?{" "}
              <Link to="/employers" className="font-semibold text-primary underline">
                Talent Sourcing Pilot →
              </Link>
            </span>
          </div>
        </article>
      )}
    </div>
  );
}
