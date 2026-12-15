import { useState } from "react";
import { Check, MessageSquareHeart, Star, X } from "lucide-react";
import { API } from "@/lib/vouch-data";

type FeedbackRole = "seeker" | "referrer" | "recruiter" | "visitor";

const ROLE_OPTIONS: { id: FeedbackRole; label: string }[] = [
  { id: "seeker", label: "Job seeker" },
  { id: "referrer", label: "Referrer" },
  { id: "recruiter", label: "Employer" },
  { id: "visitor", label: "Visitor" },
];

export function FeedbackWidget() {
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
      setError("Please write at least a few words of feedback.");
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
          aria-label="Share feedback about Vouch"
          className="w-[min(22rem,calc(100vw-2rem))] rounded-3xl border bg-card p-5 shadow-lg"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-display text-lg font-semibold">Share feedback</p>
              <p className="text-xs text-muted-foreground">
                Tell us what worked or felt confusing — our team reads every note.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setSubmitted(false);
                setError("");
              }}
              aria-label="Close feedback form"
              className="rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {submitted ? (
            <div className="mt-4 rounded-2xl bg-primary/10 p-4 text-center">
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                <Check className="h-4 w-4" /> Thanks for your feedback!
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Your note has been saved and helps us improve Vouch.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="mt-3 text-xs font-medium underline"
              >
                Send another note
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
              <div>
                <p className="text-xs font-medium text-muted-foreground">I am a</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ROLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRole(opt.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        role === opt.id
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-background text-muted-foreground hover:bg-secondary"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Experience <span className="font-normal">(optional)</span>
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
                Your note
                <textarea
                  required
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="What did you like, or what should we fix next?"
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
                {submitting ? "Sending…" : "Send feedback"}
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
          Share feedback
        </button>
      )}
    </div>
  );
}
