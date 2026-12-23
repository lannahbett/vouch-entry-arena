import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PageIntro } from "@/components/sample-badge";
import { API } from "@/lib/vouch-data";

type PendingReferrerItem = {
  id: string;
  name: string;
  company: string;
  verificationMethod: "work_email" | "linkedin";
  linkedinUrl?: string;
  role?: string;
  schools: string[];
  pastEmployers: string[];
  monthlyLimit: 1 | 2;
  createdAt: string;
};

export const Route = createFileRoute("/admin")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Referrer Review — Vouch Admin" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminReviewPage,
});

function AdminReviewPage() {
  const [secret, setSecret] = useState("");
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<PendingReferrerItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function loadQueue(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!secret.trim()) {
      setError("Enter your Vouch admin secret (VOUCH_ADMIN_SECRET or LINQ_WEBHOOK_SECRET).");
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(API.approveReferrer, {
        headers: { Authorization: `Bearer ${secret.trim()}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        pending?: PendingReferrerItem[];
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Unable to load pending referrers.");
        setLoaded(false);
        return;
      }
      setPending(data.pending ?? []);
      setLoaded(true);
    } catch {
      setError("Network error while loading pending referrers.");
    } finally {
      setLoading(false);
    }
  }

  async function handleAction(referrerId: string, action: "approve" | "reject", name: string) {
    setBusyId(referrerId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(API.approveReferrer, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${secret.trim()}`,
        },
        body: JSON.stringify({ referrerId, action }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        notified?: boolean;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? `Failed to ${action} referrer.`);
        return;
      }
      setPending((prev) => prev.filter((item) => item.id !== referrerId));
      setNotice(
        action === "approve"
          ? `Approved ${name}! Their company is now live on /companies${data.notified ? " and we texted them via Linq." : "."}`
          : `Removed pending registration for ${name}.`,
      );
    } catch {
      setError("Network error while updating referrer.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-5 py-14">
      <PageIntro eyebrow="Team review" title="Pending Insider Approvals">
        Review LinkedIn referrer sign-ups before they go live on /companies and start receiving
        candidate referral requests.
      </PageIntro>

      <form
        onSubmit={loadQueue}
        className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-sm"
      >
        <label htmlFor="admin-secret" className="block text-sm font-medium text-foreground">
          Admin Secret
        </label>
        <p className="mt-1 text-xs text-muted-foreground">
          Uses <code>VOUCH_ADMIN_SECRET</code> (or <code>LINQ_WEBHOOK_SECRET</code> if no separate
          admin secret is set). Never stored in browser storage.
        </p>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <input
            id="admin-secret"
            type="password"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            placeholder="Paste admin secret..."
            className="flex-1 rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
          >
            {loading ? "Loading..." : "Load queue"}
          </button>
        </div>

        {error && (
          <p className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p className="mt-3 rounded-lg bg-primary/10 px-3 py-2 text-xs text-primary">{notice}</p>
        )}
      </form>

      {loaded && (
        <div className="mt-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-foreground">
              Pending Queue ({pending.length})
            </h2>
            <button
              type="button"
              onClick={() => void loadQueue()}
              className="text-xs font-medium text-primary underline"
            >
              Refresh
            </button>
          </div>

          {pending.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
              No pending referrer registrations right now.
            </div>
          ) : (
            pending.map((item) => (
              <div key={item.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-semibold text-foreground">
                        {item.name}
                      </span>
                      <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                        {item.company}
                      </span>
                      <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                        {item.verificationMethod === "linkedin" ? "LinkedIn" : "Work email"}
                      </span>
                    </div>
                    {item.role && (
                      <p className="text-xs text-muted-foreground">Role: {item.role}</p>
                    )}
                    {item.linkedinUrl && (
                      <p className="text-xs">
                        <a
                          href={item.linkedinUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium text-primary underline"
                        >
                          {item.linkedinUrl}
                        </a>
                      </p>
                    )}
                    {item.schools.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Schools: {item.schools.join(", ")}
                      </p>
                    )}
                    {item.pastEmployers.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Past employers: {item.pastEmployers.join(", ")}
                      </p>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      Max {item.monthlyLimit}/month · Signed up{" "}
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleAction(item.id, "approve", item.name)}
                      className="rounded-full bg-primary px-4 py-2 text-xs font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleAction(item.id, "reject", item.name)}
                      className="rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-muted-foreground transition hover:border-destructive hover:text-destructive disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
