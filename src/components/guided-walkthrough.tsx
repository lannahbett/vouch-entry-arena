import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { getWalkthroughContent } from "@/lib/i18n-content";

/** Role picker: the visitor says who they are and sees their own steps and next action. */
export function GuidedWalkthrough({ className = "" }: { className?: string }) {
  const { locale } = useI18n();
  const copy = getWalkthroughContent(locale);
  const [trackId, setTrackId] = useState<"seeker" | "insider" | "employer">("seeker");
  const [step, setStep] = useState(0);
  const track = copy.tracks.find((t) => t.id === trackId) ?? copy.tracks[0]!;
  const current = track.steps[step] ?? track.steps[0]!;
  const last = step === track.steps.length - 1;

  return (
    <section
      className={`rounded-3xl border bg-card p-6 md:p-8 ${className}`}
      aria-labelledby="walkthrough-title"
    >
      <p className="text-sm font-medium uppercase tracking-widest text-accent">{copy.eyebrow}</p>
      <h2 id="walkthrough-title" className="mt-2 font-display text-3xl font-semibold md:text-4xl">
        {copy.heading}
      </h2>
      <div className="mt-6 grid gap-2 sm:grid-cols-3" role="tablist">
        {copy.tracks.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={t.id === trackId}
            onClick={() => {
              setTrackId(t.id);
              setStep(0);
            }}
            className={`rounded-full border-2 px-4 py-3 text-base font-semibold transition-colors ${
              t.id === trackId
                ? "border-primary bg-primary text-primary-foreground"
                : "border-primary/20 bg-background hover:bg-muted"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-xl text-lg">{track.summary}</p>
        <Link
          to={track.cta.to}
          className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-foreground"
        >
          {track.cta.label} →
        </Link>
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-[200px_1fr]">
        <ol className="flex gap-2 md:flex-col">
          {track.steps.map((s, i) => (
            <li key={s.title}>
              <button
                onClick={() => setStep(i)}
                className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${
                  i === step
                    ? "bg-secondary font-semibold text-foreground"
                    : "text-muted-foreground"
                }`}
              >
                <span className="font-display text-lg text-accent">{i + 1}</span>
                <span className="hidden md:inline">{s.title}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="rounded-2xl bg-secondary p-6" aria-live="polite">
          <p className="text-xs text-muted-foreground">
            {copy.stepOf(step + 1, track.steps.length)}
          </p>
          <h3 className="mt-1 text-xl font-semibold">{current.title}</h3>
          <p className="mt-2 text-muted-foreground">{current.body}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {step > 0 && (
              <button
                onClick={() => setStep(step - 1)}
                className="rounded-full border bg-background px-4 py-2 text-sm font-medium"
              >
                {copy.back}
              </button>
            )}
            {!last && (
              <button
                onClick={() => setStep(step + 1)}
                className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground"
              >
                {copy.next}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
