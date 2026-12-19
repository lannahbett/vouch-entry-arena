import { useState } from "react";
import { Check, MessageSquareHeart, Star, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { getFeedbackWidgetCopy } from "@/lib/i18n-content";
import { API } from "@/lib/vouch-data";

type FeedbackRole = "seeker" | "referrer" | "recruiter" | "visitor";

const ROLE_IDS: FeedbackRole[] = ["seeker", "referrer", "recruiter", "visitor"];

export function FeedbackWidget() {
  const { locale } = useI18n();
  const copy = getFeedbackWidgetCopy(locale);

  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<FeedbackRole>("visitor");
  const [rating, setRating] = useState<number>(0);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 3) {
      setError(copy.tooShort);
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const page = typeof window !== "undefined" ? window.location.pathname : "/";
      const res = await fetch(API.feedback, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          message: trimmed,
          page,
          ...(rating >= 1 && rating <= 5 ? { rating } : {}),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not send feedback. Please try again.");
        return;
      }
      setSubmitted(true);
      setMessage("");
      setRating(0);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed right-4 bottom-4 z-40">
      {open ? (
        <div
          role="dialog"
          aria-label={copy.title}
          className="w-[min(22rem,calc(100vw-2rem))] rounded-3xl border bg-card p-5 shadow-lg"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-display text-lg font-semibold">{copy.title}</p>
              <p className="text-xs text-muted-foreground">{copy.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setSubmitted(false);
                setError("");
              }}
              aria-label={copy.closeAria}
              className="rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {submitted ? (
            <div className="mt-4 rounded-2xl bg-primary/10 p-4 text-center">
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                <Check className="h-4 w-4" /> {copy.thanksTitle}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{copy.thanksBody}</p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="mt-3 text-xs font-medium underline"
              >
                {copy.sendAnother}
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{copy.roleLabel}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ROLE_IDS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setRole(id)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        role === id
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-background text-muted-foreground hover:bg-secondary"
                      }`}
                    >
                      {copy.roles[id]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  {copy.ratingLabel} <span className="font-normal">{copy.optional}</span>
                </p>
                <div className="mt-1 flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`Rate ${star} out of 5`}
                      onClick={() => setRating(star)}
                      className="rounded-md p-1 hover:bg-secondary"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          star <= rating ? "fill-accent text-accent" : "text-muted-foreground/40"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <label className="block text-xs font-medium text-muted-foreground">
                {copy.noteLabel}
                <textarea
                  required
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={copy.placeholder}
                  className="mt-1 w-full rounded-2xl border bg-background px-3 py-2 text-sm text-foreground outline-hidden focus:ring-2 focus:ring-ring"
                />
              </label>

              {error && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-primary py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
              >
                {submitting ? copy.sending : copy.submit}
              </button>
            </form>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          className="inline-flex items-center gap-2 rounded-full border bg-card px-4 py-2.5 text-sm font-medium text-foreground shadow-soft transition-transform hover:-translate-y-0.5 hover:bg-secondary"
        >
          <MessageSquareHeart className="h-4 w-4 text-accent" aria-hidden="true" />
          {copy.trigger}
        </button>
      )}
    </div>
  );
}
