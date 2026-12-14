import { BadgeCheck, HandCoins, Lock } from "lucide-react";

const PROMISES = [
  { icon: HandCoins, title: "Strictly free", body: "No referral fees, no bounties, no cuts. Vouch never pays referrers. If anyone asks you for money, text REPORT." },
  { icon: BadgeCheck, title: "Verified insiders", body: "Every referrer confirms their work email before they get a single request." },
  { icon: Lock, title: "Consent-first privacy", body: "Referrers see a short summary. Your CV and contact details are shared only after they reply YES." },
];

export function TrustPromises({ className = "" }: { className?: string }) {
  return (
    <div className={`grid gap-6 md:grid-cols-3 ${className}`}>
      {PROMISES.map((p) => (
        <div key={p.title} className="rounded-3xl border bg-card p-6">
          <p.icon className="h-6 w-6 text-accent" />
          <h3 className="mt-3 font-display text-xl font-semibold">{p.title}</h3>
          <p className="mt-2 text-muted-foreground">{p.body}</p>
        </div>
      ))}
    </div>
  );
}
