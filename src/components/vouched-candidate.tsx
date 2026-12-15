import { BadgeCheck } from "lucide-react";
import { SampleBadge } from "@/components/sample-badge";
import { SAMPLE_VOUCHED_CANDIDATE } from "@/lib/vouch-data";

/** Example of the candidate summary a hiring team receives. */
export function VouchedCandidate({ className = "" }: { className?: string }) {
  const c = SAMPLE_VOUCHED_CANDIDATE;
  return (
    <article className={`rounded-3xl border bg-card p-6 ${className}`}>
      <SampleBadge>Example candidate — not a real person</SampleBadge>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">Applying for</p>
          <h3 className="font-display text-2xl font-semibold">{c.role}</h3>
        </div>
        <p className="shrink-0 text-right">
          <span className="font-display text-4xl font-semibold text-primary">{c.score}%</span>
          <span className="block text-xs text-muted-foreground">estimated fit</span>
        </p>
      </div>
      <p className="mt-4 flex items-center gap-2 font-medium">
        <BadgeCheck className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        Vouched by {c.vouchedBy}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{c.sharedBackground}</p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {c.strengths.map((s) => (
          <li key={s} className="rounded-full bg-secondary px-3 py-1 text-sm">{s}</li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted-foreground">{c.privacy}</p>
    </article>
  );
}
