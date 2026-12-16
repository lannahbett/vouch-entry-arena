import { Link } from "@tanstack/react-router";
import { Check, Lightbulb, Sparkles } from "lucide-react";
import { SampleBadge } from "@/components/sample-badge";
import type { StructuredFitReport } from "@/lib/fit-engine";
import { SAMPLE_FIT_REPORT } from "@/lib/vouch-data";

export function FitReport({ liveReport }: { liveReport?: StructuredFitReport }) {
  if (liveReport) {
    const badgeLabel =
      liveReport.source === "ai"
        ? "Your personal AI CV review"
        : liveReport.source === "skills_analysis"
          ? "Based on your uploaded CV & skills"
          : "Add your PDF CV or skills for a personal score";

    return (
      <article
        className="rounded-3xl border-2 border-primary/30 bg-card p-5 shadow-soft sm:p-8"
        aria-label="Your Smarter Fit report"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> {badgeLabel}
        </span>
        <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-accent">
              {liveReport.proUnlocked ? "Vouch Pro Fit Pack" : "Smarter Fit · Live"}
            </p>
            <h3 className="mt-1 font-display text-2xl font-semibold">
              {liveReport.role} at {liveReport.company}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Personalized against your uploaded CV / skills — raw PDF never stored.
            </p>
          </div>
          <div className="rounded-2xl bg-secondary px-5 py-3">
            <p className="font-display text-3xl font-semibold">
              {liveReport.score !== null ? `${liveReport.score}%` : "—"}
            </p>
            <p className="text-xs text-muted-foreground">
              {liveReport.score !== null ? "Estimated fit from your CV" : "Upload CV for score"}
            </p>
          </div>
        </div>
        <div className="mt-7 grid gap-6 md:grid-cols-2">
          <div>
            <h4 className="flex items-center gap-2 font-semibold">
              <Check className="h-4 w-4 text-primary" />3 candidate strengths
            </h4>
            <ul className="mt-3 space-y-4">
              {liveReport.strengths.map((s) => (
                <li key={s.title}>
                  <p className="text-sm font-medium">{s.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{s.detail}</p>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="flex items-center gap-2 font-semibold">
              <Lightbulb className="h-4 w-4 text-accent" />2 improvement areas
            </h4>
            <ul className="mt-3 space-y-4">
              {liveReport.improvements.map((s) => (
                <li key={s.title}>
                  <p className="text-sm font-medium">{s.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{s.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-7 rounded-2xl bg-secondary p-5">
          <h4 className="flex items-center gap-2 font-semibold">
            <Sparkles className="h-4 w-4" />1 actionable CV suggestion
          </h4>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Before
          </p>
          <p className="mt-1 text-sm">{liveReport.cvSuggestion.before}</p>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-primary">
            Suggested rewrite
          </p>
          <p className="mt-1 text-sm">{liveReport.cvSuggestion.after}</p>
          <p className="mt-3 text-xs text-muted-foreground">{liveReport.cvSuggestion.action}</p>
        </div>
        <p className="mt-5 text-xs text-muted-foreground">
          Referrals and matching stay 100% free. Text DELETE anytime to erase your saved profile.
        </p>
      </article>
    );
  }

  const report = SAMPLE_FIT_REPORT;
  return (
    <article
      className="rounded-3xl border bg-card p-5 shadow-soft sm:p-8"
      aria-label="Sample fit report"
    >
      <SampleBadge>Sample report — illustrative, not your personal assessment</SampleBadge>
      <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-accent">Smarter Fit</p>
          <h3 className="mt-1 font-display text-2xl font-semibold">{report.role}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Example candidate: {report.candidate} · LUMS · Careem
          </p>
        </div>
        <div className="rounded-2xl bg-secondary px-5 py-3">
          <p className="font-display text-3xl font-semibold">{report.score}%</p>
          <p className="text-xs text-muted-foreground">Illustrative fit, not hiring odds</p>
        </div>
      </div>
      <div className="mt-7 grid gap-6 md:grid-cols-2">
        <div>
          <h4 className="flex items-center gap-2 font-semibold">
            <Check className="h-4 w-4 text-primary" />3 candidate strengths
          </h4>
          <ul className="mt-3 space-y-4">
            {report.strengths.map((s) => (
              <li key={s.title}>
                <p className="text-sm font-medium">{s.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{s.detail}</p>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="flex items-center gap-2 font-semibold">
            <Lightbulb className="h-4 w-4 text-accent" />2 improvement areas
          </h4>
          <ul className="mt-3 space-y-4">
            {report.improvements.map((s) => (
              <li key={s.title}>
                <p className="text-sm font-medium">{s.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{s.detail}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mt-7 rounded-2xl bg-secondary p-5">
        <h4 className="flex items-center gap-2 font-semibold">
          <Sparkles className="h-4 w-4" />1 actionable CV suggestion
        </h4>
        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Before
        </p>
        <p className="mt-1 text-sm">{report.cvSuggestion.before}</p>
        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-primary">
          Suggested rewrite
        </p>
        <p className="mt-1 text-sm">{report.cvSuggestion.after}</p>
        <p className="mt-3 text-xs text-muted-foreground">{report.cvSuggestion.action}</p>
      </div>
      <p className="mt-5 text-xs text-muted-foreground">
        This example is prewritten, not generated from your job link. Referrals stay free; paying
        for coaching never changes your matches.
      </p>
    </article>
  );
}

export function FitReportPreview() {
  return (
    <details className="mt-10 rounded-3xl border bg-secondary p-5 sm:p-8">
      <summary className="cursor-pointer font-display text-2xl font-semibold">
        Preview the $5 Pro Fit Pack
      </summary>
      <p className="mt-3 text-sm text-muted-foreground">
        See the sample report and what the planned pack includes before deciding. No payment is
        taken here.
      </p>
      <div className="mt-5">
        <FitReport />
      </div>
      <details className="mt-5 rounded-2xl border bg-card p-5">
        <summary className="cursor-pointer font-semibold">Preview purchase — no payment</summary>
        <p className="mt-4 font-display text-2xl">Vouch Pro Fit Pack · $5 USD</p>
        <p className="mt-2 text-sm text-muted-foreground">
          One-time payment for coaching on 5 jobs: full fit reports, CV suggestions and deeper TIPS.
          No subscription. Referrals and matching stay free.
        </p>
        <p className="mt-3 text-sm font-medium">
          Checkout is not available yet. This preview creates no order and does not unlock Pro.
        </p>
        <Link
          to="/try"
          className="mt-4 inline-block rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground"
        >
          Try the free simulator
        </Link>
      </details>
    </details>
  );
}
