import { Link } from "@tanstack/react-router";
import { Compass, Globe } from "lucide-react";
import { LOCALE_OPTIONS, useI18n, type TranslationKey } from "@/lib/i18n";
import { getWelcomeTourContent, openWelcomeTour } from "@/lib/i18n-content";

const NAV: {
  to: "/try" | "/refer" | "/employers" | "/companies" | "/pricing";
  key: TranslationKey;
}[] = [
  { to: "/try", key: "nav.try" },
  { to: "/refer", key: "nav.refer" },
  { to: "/employers", key: "nav.employers" },
  { to: "/companies", key: "nav.companies" },
  { to: "/pricing", key: "nav.pricing" },
];

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2">
      <img src="/favicon.svg" alt="" className="h-8 w-8" />
      <span className="font-display text-2xl font-semibold tracking-tight">Vouch</span>
    </Link>
  );
}

function LanguageSwitcher() {
  const { locale, setLocale } = useI18n();
  return (
    <div
      role="group"
      aria-label="Language"
      className="inline-flex items-center gap-0.5 rounded-full border bg-secondary/70 p-0.5 text-xs"
    >
      <Globe className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
      {LOCALE_OPTIONS.map((opt) => (
        <button
          key={opt.code}
          type="button"
          title={opt.label}
          aria-pressed={locale === opt.code}
          onClick={() => setLocale(opt.code)}
          className={`rounded-full px-2 py-1 font-semibold transition-colors ${
            locale === opt.code
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {opt.short}
        </button>
      ))}
    </div>
  );
}

export function SiteHeader() {
  const { locale, t } = useI18n();
  const tourLabel = getWelcomeTourContent(locale).headerButton;
  return (
    <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              className="rounded-full px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              activeProps={{ className: "bg-secondary text-foreground" }}
            >
              {t(n.key)}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openWelcomeTour}
            className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
          >
            <Compass className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span className="hidden sm:inline">{tourLabel}</span>
            <span className="sm:hidden">Tour</span>
          </button>
          <LanguageSwitcher />
          <Link
            to="/try"
            className="rounded-full bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground md:hidden"
          >
            {t("nav.try")}
          </Link>
        </div>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-4 pb-2 md:hidden">
        {NAV.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            className="shrink-0 rounded-full px-3 py-1 text-xs text-muted-foreground"
            activeProps={{ className: "bg-secondary text-foreground" }}
          >
            {t(n.key)}
          </Link>
        ))}
      </nav>
    </header>
  );
}

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="border-t bg-secondary/50">
      <div className="mx-auto grid max-w-6xl gap-6 px-5 py-10 text-sm text-muted-foreground md:grid-cols-3">
        <div>
          <Logo />
          <p className="mt-3">{t("footer.tagline")}</p>
        </div>
        <div className="space-y-1">
          <p className="font-medium text-foreground">{t("footer.promisesTitle")}</p>
          <p>{t("footer.promise1")}</p>
          <p>{t("footer.promise2")}</p>
        </div>
        <div className="space-y-1">
          <p className="font-medium text-foreground">{t("footer.wrongTitle")}</p>
          <p>
            {t("footer.reportPrefix")}{" "}
            <Link to="/profile" className="underline">
              {t("footer.deleteLink")}
            </Link>
            .
          </p>
          <p>
            <Link to="/story" className="underline">
              {t("footer.story")}
            </Link>{" "}
            ·{" "}
            <Link to="/mirror" className="underline">
              {t("footer.mirror")}
            </Link>{" "}
            ·{" "}
            <Link to="/faq" className="underline">
              {t("footer.faq")}
            </Link>{" "}
            ·{" "}
            <Link to="/changelog" className="underline">
              {t("footer.changelog")}
            </Link>
          </p>
          <p>
            <Link to="/privacy" className="underline">
              {t("footer.privacy")}
            </Link>{" "}
            ·{" "}
            <Link to="/terms" className="underline">
              {t("footer.terms")}
            </Link>
          </p>
          <p>Built for Merry Shipmas 2026 🎄</p>
        </div>
      </div>
    </footer>
  );
}
