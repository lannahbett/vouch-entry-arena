import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  Compass,
  FileText,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { getWelcomeTourContent, OPEN_TOUR_EVENT } from "@/lib/i18n-content";

const TOUR_DISMISSED_KEY = "vouch_welcome_tour_v1";

export function WelcomeTourModal() {
  const { locale } = useI18n();
  const copy = getWelcomeTourContent(locale);

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"hub" | "steps">("hub");
  const [stepIndex, setStepIndex] = useState(0);

  // Auto-open once for first-time visitors on main pages (never on /admin or shared /card/* links)
  useEffect(() => {
    try {
      const path = window.location.pathname;
      if (path.startsWith("/admin") || path.startsWith("/card/")) return;
      const seen = window.localStorage.getItem(TOUR_DISMISSED_KEY);
      if (!seen) {
        setOpen(true);
      }
    } catch {
      // Ignore restricted storage
    }
  }, []);

  // Allow reopening from header button ("Welcome tour") anytime
  useEffect(() => {
    function handleOpen() {
      setMode("hub");
      setStepIndex(0);
      setOpen(true);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        try {
          window.localStorage.setItem(TOUR_DISMISSED_KEY, "1");
        } catch {
          // ignore
        }
      }
    }
    window.addEventListener(OPEN_TOUR_EVENT, handleOpen);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener(OPEN_TOUR_EVENT, handleOpen);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  function dismiss() {
    setOpen(false);
    try {
      window.localStorage.setItem(TOUR_DISMISSED_KEY, "1");
    } catch {
      // ignore
    }
  }

  if (!open) return null;

  const currentStep = copy.steps[stepIndex] ?? copy.steps[0]!;
  const isLast = stepIndex === copy.steps.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vouch-welcome-tour-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border bg-background p-6 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border bg-secondary/80 px-3 py-1 text-xs font-medium text-primary">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {copy.privateBadge}
            </span>
            <h2
              id="vouch-welcome-tour-title"
              className="mt-3 font-display text-3xl font-semibold tracking-tight text-foreground"
            >
              {mode === "hub" ? copy.title : currentStep.title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode === "hub" ? copy.subtitle : currentStep.eyebrow}
            </p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close welcome tour"
            className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {mode === "hub" ? (
          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setMode("steps");
                setStepIndex(0);
              }}
              className="flex w-full items-start gap-3 rounded-2xl border-2 border-primary/40 bg-card px-4 py-3.5 text-left transition-colors hover:bg-secondary/70"
            >
              <Compass className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-semibold text-foreground">{copy.quickLinks.walkthrough}</p>
                <p className="text-xs text-muted-foreground">{copy.quickLinks.walkthroughSub}</p>
              </div>
            </button>

            <Link
              to="/try"
              onClick={dismiss}
              className="flex w-full items-start gap-3 rounded-2xl border bg-card px-4 py-3 text-left transition-colors hover:bg-secondary/70"
            >
              <MessageSquare className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-semibold text-foreground">{copy.quickLinks.simulator}</p>
                <p className="text-xs text-muted-foreground">{copy.quickLinks.simulatorSub}</p>
              </div>
            </Link>

            <Link
              to="/story"
              onClick={dismiss}
              className="flex w-full items-start gap-3 rounded-2xl border bg-card px-4 py-3 text-left transition-colors hover:bg-secondary/70"
            >
              <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-semibold text-foreground">{copy.quickLinks.story}</p>
                <p className="text-xs text-muted-foreground">{copy.quickLinks.storySub}</p>
              </div>
            </Link>

            <Link
              to="/changelog"
              onClick={dismiss}
              className="flex w-full items-start gap-3 rounded-2xl border bg-card px-4 py-3 text-left transition-colors hover:bg-secondary/70"
            >
              <FileText className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-semibold text-foreground">{copy.quickLinks.changelog}</p>
                <p className="text-xs text-muted-foreground">{copy.quickLinks.changelogSub}</p>
              </div>
            </Link>

            <Link
              to="/mirror"
              onClick={dismiss}
              className="flex w-full items-start gap-3 rounded-2xl border bg-card px-4 py-3 text-left transition-colors hover:bg-secondary/70"
            >
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-semibold text-foreground">{copy.quickLinks.mirror}</p>
                <p className="text-xs text-muted-foreground">{copy.quickLinks.mirrorSub}</p>
              </div>
            </Link>

            <div className="pt-3">
              <button
                type="button"
                onClick={() => {
                  setMode("steps");
                  setStepIndex(0);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-3.5 text-sm font-semibold text-primary-foreground shadow-soft transition-opacity hover:opacity-95"
              >
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
                {copy.startButton}
              </button>
              <button
                type="button"
                onClick={dismiss}
                className="mt-2 w-full py-2 text-center text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                {copy.skipButton}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5">
            {/* Step progress pills */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {copy.steps.map((s, idx) => (
                  <button
                    key={s.eyebrow}
                    type="button"
                    aria-label={copy.stepOf(idx + 1, copy.steps.length)}
                    onClick={() => setStepIndex(idx)}
                    className={`h-2 rounded-full transition-all ${
                      idx === stepIndex ? "w-8 bg-primary" : "w-2 bg-primary/25 hover:bg-primary/45"
                    }`}
                  />
                ))}
              </div>
              <span className="text-xs font-medium text-muted-foreground">
                {copy.stepOf(stepIndex + 1, copy.steps.length)}
              </span>
            </div>

            <div className="mt-4 rounded-2xl border bg-card p-5">
              <p className="text-sm leading-relaxed text-foreground">{currentStep.body}</p>
              <ul className="mt-4 space-y-2 text-xs leading-relaxed text-muted-foreground">
                {currentStep.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <Link
                to={currentStep.actionTo}
                onClick={dismiss}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-secondary px-4 py-2 text-xs font-semibold text-primary transition-colors hover:bg-secondary/80"
              >
                {currentStep.actionLabel}
              </Link>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (stepIndex === 0) {
                    setMode("hub");
                  } else {
                    setStepIndex((i) => Math.max(0, i - 1));
                  }
                }}
                className="rounded-full border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-secondary"
              >
                {stepIndex === 0 ? copy.hubButton : copy.backButton}
              </button>

              {isLast ? (
                <button
                  type="button"
                  onClick={dismiss}
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
                >
                  {copy.finishButton}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStepIndex((i) => Math.min(copy.steps.length - 1, i + 1))}
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
                >
                  {copy.nextButton}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
