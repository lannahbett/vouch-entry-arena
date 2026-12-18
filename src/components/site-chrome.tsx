import { Link } from "@tanstack/react-router";

const NAV = [
  { to: "/try", label: "Try it" },
  { to: "/refer", label: "For insiders" },
  { to: "/employers", label: "For talent sourcers" },
  { to: "/companies", label: "Companies" },
  { to: "/pricing", label: "Pricing" },
] as const;

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2">
      <img src="/favicon.svg" alt="" className="h-8 w-8" />
      <span className="font-display text-2xl font-semibold tracking-tight">Vouch</span>
    </Link>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              className="rounded-full px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              activeProps={{ className: "bg-secondary text-foreground" }}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <Link
          to="/try"
          className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground md:hidden"
        >
          Try it
        </Link>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-4 pb-2 md:hidden">
        {NAV.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            className="shrink-0 rounded-full px-3 py-1 text-xs text-muted-foreground"
            activeProps={{ className: "bg-secondary text-foreground" }}
          >
            {n.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t bg-secondary/50">
      <div className="mx-auto grid max-w-6xl gap-6 px-5 py-10 text-sm text-muted-foreground md:grid-cols-3">
        <div>
          <Logo />
          <p className="mt-3">Your next opportunity is one text away.</p>
        </div>
        <div className="space-y-1">
          <p className="font-medium text-foreground">Our promises</p>
          <p>Referrals are always free. Vouch never pays referrers.</p>
          <p>Your details stay private until a referrer says YES.</p>
        </div>
        <div className="space-y-1">
          <p className="font-medium text-foreground">Something wrong?</p>
          <p>
            Text REPORT at any time, or{" "}
            <Link to="/profile" className="underline">
              delete your data
            </Link>
            .
          </p>
          <p>
            <Link to="/story" className="underline">
              Why Vouch
            </Link>{" "}
            ·{" "}
            <Link to="/mirror" className="underline">
              Live mirror
            </Link>{" "}
            ·{" "}
            <Link to="/faq" className="underline">
              FAQ
            </Link>{" "}
            ·{" "}
            <Link to="/changelog" className="underline">
              Changelog
            </Link>
          </p>
          <p>
            <Link to="/privacy" className="underline">
              Privacy
            </Link>{" "}
            ·{" "}
            <Link to="/terms" className="underline">
              Terms
            </Link>
          </p>
          <p>Built for Merry Shipmas 2026 🎄</p>
        </div>
      </div>
    </footer>
  );
}
