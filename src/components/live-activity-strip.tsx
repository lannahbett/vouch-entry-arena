import { useQuery } from "@tanstack/react-query";
import { Globe, MessageSquareText, ShieldCheck, Users } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { getLiveActivityCopy } from "@/lib/i18n-content";
import { API } from "@/lib/vouch-data";

type MetricsPayload = {
  ok?: boolean;
  metrics?: {
    seekersOnboarded: number;
    verifiedReferrers: number;
    activeCompanies: number;
    requestsSent: number;
    feedbackNotes: number;
    visitors?: {
      uniqueVisitors: number;
      totalVisits: number;
      countries: { code: string; name: string; count: number }[];
    };
  };
};

async function fetchLiveMetrics(): Promise<MetricsPayload["metrics"] | null> {
  try {
    const res = await fetch(API.metrics);
    if (!res.ok) return null;
    const data = (await res.json()) as MetricsPayload;
    return data.ok && data.metrics ? data.metrics : null;
  } catch {
    return null;
  }
}

export function LiveActivityStrip({ className = "" }: { className?: string }) {
  const { locale } = useI18n();
  const copy = getLiveActivityCopy(locale);

  const { data } = useQuery({
    queryKey: ["live-metrics"],
    queryFn: fetchLiveMetrics,
    refetchInterval: 30_000,
    staleTime: 15_000,
  });

  const visitors = data?.visitors;
  const uniqueVisitors = visitors?.uniqueVisitors ?? 0;
  const countries = visitors?.countries ?? [];
  const verifiedReferrers = data?.verifiedReferrers ?? 0;
  const seekersOnboarded = data?.seekersOnboarded ?? 0;
  const requestsSent = data?.requestsSent ?? 0;

  return (
    <section
      aria-label={copy.heading}
      className={`rounded-3xl border bg-card p-6 shadow-soft ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
            {copy.badge}
          </span>
          <h2 className="font-display text-lg font-semibold">{copy.heading}</h2>
        </div>
        <p className="text-xs text-muted-foreground">{copy.privacyNote}</p>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl bg-secondary/70 p-4">
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Globe className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {copy.uniqueVisitors}
          </dt>
          <dd className="mt-1 font-display text-3xl font-semibold text-foreground">
            {data ? uniqueVisitors : "—"}
          </dd>
        </div>

        <div className="rounded-2xl bg-secondary/70 p-4">
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {copy.verifiedInsiders}
          </dt>
          <dd className="mt-1 font-display text-3xl font-semibold text-foreground">
            {data ? verifiedReferrers : "—"}
          </dd>
        </div>

        <div className="rounded-2xl bg-secondary/70 p-4">
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {copy.seekersOnboarded}
          </dt>
          <dd className="mt-1 font-display text-3xl font-semibold text-foreground">
            {data ? seekersOnboarded : "—"}
          </dd>
        </div>

        <div className="rounded-2xl bg-secondary/70 p-4">
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <MessageSquareText className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {copy.referralRequests}
          </dt>
          <dd className="mt-1 font-display text-3xl font-semibold text-foreground">
            {data ? requestsSent : "—"}
          </dd>
        </div>
      </dl>

      {countries.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-muted-foreground">
            {copy.visitorsFrom(countries.length)}
          </span>
          {countries.slice(0, 8).map((c) => (
            <span
              key={c.code}
              className="rounded-full border bg-background px-2.5 py-0.5 text-foreground"
            >
              {c.name} <span className="text-muted-foreground">· {c.count}</span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
