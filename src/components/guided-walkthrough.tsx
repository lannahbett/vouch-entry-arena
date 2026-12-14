import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { WALKTHROUGH } from "@/lib/vouch-data";

export function GuidedWalkthrough({ className = "" }: { className?: string }) {
  const [trackId, setTrackId] = useState<(typeof WALKTHROUGH)[number]["id"]>("seeker");
  const [step, setStep] = useState(0);
  const track = WALKTHROUGH.find((t) => t.id === trackId) ?? WALKTHROUGH[0]!;
  const current = track.steps[step] ?? track.steps[0]!;
  const last = step === track.steps.length - 1;

  return (
    <section className={`rounded-3xl border bg-card p-6 md:p-8 ${className}`} aria-labelledby="walkthrough-title">
      <p className="text-sm font-medium uppercase tracking-widest text-accent">Guided tour</p>
      <h2 id="walkthrough-title" className="mt-2 font-display text-3xl font-semibold md:text-4xl">How would you like to explore Vouch?</h2>
      <div className="mt-6 flex flex-wrap gap-2" role="tablist">
        {WALKTHROUGH.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={t.id === trackId}
            onClick={() => { setTrackId(t.id); setStep(0); }}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${t.id === trackId ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-[200px_1fr]">
        <ol className="flex gap-2 md:flex-col">
          {track.steps.map((s, i) => (
            <li key={s.title}>
              <button onClick={() => setStep(i)} className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${i === step ? "bg-secondary font-semibold text-foreground" : "text-muted-foreground"}`}>
                <span className="font-display text-lg text-accent">{i + 1}</span>
                <span className="hidden md:inline">{s.title}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="rounded-2xl bg-secondary p-6" aria-live="polite">
          <p className="text-xs text-muted-foreground">Step {step + 1} of {track.steps.length}</p>
          <h3 className="mt-1 text-xl font-semibold">{current.title}</h3>
          <p className="mt-2 text-muted-foreground">{current.body}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {step > 0 && (
              <button onClick={() => setStep(step - 1)} className="rounded-full border bg-background px-4 py-2 text-sm font-medium">Back</button>
            )}
            {last ? (
              <Link to={track.cta.to} className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground">{track.cta.label} →</Link>
            ) : (
              <button onClick={() => setStep(step + 1)} className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground">Next step</button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
