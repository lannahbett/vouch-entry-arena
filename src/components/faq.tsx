import { useI18n } from "@/lib/i18n";
import { getLocalizedFaq } from "@/lib/i18n-content";
import { FAQ, type FaqGroup } from "@/lib/vouch-data";

/** Expandable questions. Pass `groups` to show only some sections, `showTitles` for section headings. */
export function Faq({
  groups,
  showTitles = true,
}: {
  groups?: FaqGroup["id"][];
  showTitles?: boolean;
}) {
  const { locale } = useI18n();
  const localized = getLocalizedFaq(locale, FAQ);
  const list = groups ? localized.filter((g) => groups.includes(g.id)) : localized;
  return (
    <div className="space-y-10">
      {list.map((g) => (
        <div key={g.id}>
          {showTitles && <h3 className="font-display text-2xl font-semibold">{g.title}</h3>}
          <div className={`${showTitles ? "mt-4" : ""} divide-y rounded-3xl border bg-card`}>
            {g.items.map((f) => (
              <details key={f.q} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0">{f.q}</span>
                  <span
                    aria-hidden
                    className="shrink-0 text-xl leading-none text-accent transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-2 text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
