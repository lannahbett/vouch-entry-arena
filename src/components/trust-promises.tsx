import { BadgeCheck, HandCoins, Lock } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { getTrustPromises } from "@/lib/i18n-content";

const ICONS = [HandCoins, BadgeCheck, Lock] as const;

export function TrustPromises({ className = "" }: { className?: string }) {
  const { locale } = useI18n();
  const promises = getTrustPromises(locale);

  return (
    <div className={`grid gap-6 md:grid-cols-3 ${className}`}>
      {promises.map((p, idx) => {
        const Icon = ICONS[idx] ?? Lock;
        return (
          <div key={p.title} className="rounded-3xl border bg-card p-6">
            <Icon className="h-6 w-6 text-accent" />
            <h3 className="mt-3 font-display text-xl font-semibold">{p.title}</h3>
            <p className="mt-2 text-muted-foreground">{p.body}</p>
          </div>
        );
      })}
    </div>
  );
}
