import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { FileUp, Paperclip, Send } from "lucide-react";
import { Bubble, PhoneFrame } from "@/components/phone-chat";
import { InsiderPreview } from "@/components/insider-preview";
import { ScanToText } from "@/components/scan-to-text";
import { FitReport } from "@/components/fit-report";
import { PageIntro, SampleBadge } from "@/components/sample-badge";
import { VouchedCandidate } from "@/components/vouched-candidate";
import type { StructuredFitReport } from "@/lib/fit-engine";
import { useI18n } from "@/lib/i18n";
import {
  API,
  WALKTHROUGH,
  sampleFitTips,
  simulateReply,
  type SimState,
  type Turn,
} from "@/lib/vouch-data";

export const Route = createFileRoute("/try")({
  staticData: { sitemap: true },
  // Which visitor the page is showing; job seeker when absent.
  validateSearch: (search: Record<string, unknown>): { role?: "insider" | "employer" } => {
    const role = search["role"];
    return role === "insider" || role === "employer" ? { role } : {};
  },
  head: () => ({
    meta: [
      { title: "Try Vouch in your browser — Vouch" },
      {
        name: "description",
        content: "A web simulator of the Vouch text conversation, for anyone without an iPhone.",
      },
      { property: "og:title", content: "Try Vouch in your browser" },
      {
        property: "og:description",
        content: "Walk through a full referral conversation without a phone.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TryPage,
});

const QUICK = ["START", "Sara, LUMS, Careem", "https://careers.acme.com/jobs/123", "ASK", "TIPS"];
const REFERRER_QUICK = ["YES", "FLAG", "NO"];

function newSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `sim-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

type BrainApiResult = {
  ok?: boolean;
  error?: string;
  sessionId?: string;
  stage?: string;
  replies?: string[];
  referrerPreview?: string;
  fitReport?: StructuredFitReport;
  fitCardUrl?: string;
};

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

function TryPage() {
  const { locale, t } = useI18n();
  const role = Route.useSearch().role ?? "seeker";
  const [turns, setTurns] = useState<Turn[]>([]);
  const [state, setState] = useState<SimState>({ stage: "idle" });
  const [brainStage, setBrainStage] = useState<string>("idle");
  const [sessionId, setSessionId] = useState<string>(() => newSessionId());
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [showFitReport, setShowFitReport] = useState(false);
  const [liveFitReport, setLiveFitReport] = useState<StructuredFitReport | undefined>(undefined);
  const [fitCardUrl, setFitCardUrl] = useState("");
  const [copiedCard, setCopiedCard] = useState(false);
  const [cvUploadError, setCvUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [turns]);

  async function handleCvFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || sending) return;
    if (file.size > 4 * 1024 * 1024) {
      setCvUploadError("Please choose a PDF or TXT CV under 4 MB.");
      return;
    }
    setCvUploadError("");
    setSending(true);
    setTurns((prev) => [...prev, { from: "seeker", text: `📎 Uploaded CV: ${file.name}` }]);

    try {
      const cvPdfBase64 = await readFileAsBase64(file);
      const res = await fetch(API.brain, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          channel: "web",
          cvPdfBase64,
          cvMimeType: file.type || "application/pdf",
          cvFileName: file.name,
        }),
      });
      const data = (await res.json()) as BrainApiResult;
      if (!res.ok || !data.ok) {
        setCvUploadError(data.error ?? "Could not read your CV. Please try a PDF under 4 MB.");
        return;
      }
      if (data.sessionId) setSessionId(data.sessionId);
      if (data.stage) setBrainStage(data.stage);
      if (data.fitReport) {
        setLiveFitReport(data.fitReport);
        setShowFitReport(true);
      }
      if (data.fitCardUrl) {
        setFitCardUrl(data.fitCardUrl);
        setCopiedCard(false);
      }
      const nextTurns: Turn[] = (data.replies ?? []).map((r) => ({ from: "vouch", text: r }));
      setTurns((prev) => [...prev, ...nextTurns]);
    } catch {
      setCvUploadError("Network error while reading your CV. Please try again.");
    } finally {
      setSending(false);
    }
  }

  async function send(text: string, role: "seeker" | "referrer" = "seeker") {
    const tText = text.trim();
    if (!tText || sending) return;
    setSending(true);
    setInput("");

    const outgoingRole: Turn["from"] =
      role === "referrer" || (brainStage === "sent" && /^(YES|FLAG|NO)$/i.test(tText))
        ? "referrer"
        : "seeker";

    setTurns((prev) => [...prev, { from: outgoingRole, text: tText }]);

    try {
      const res = await fetch(API.brain, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          message: tText,
          role: outgoingRole,
          channel: "web",
          locale,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as BrainApiResult;
      if (data.sessionId) setSessionId(data.sessionId);
      if (data.stage) setBrainStage(data.stage);
      if (data.fitReport) {
        setLiveFitReport(data.fitReport);
        setShowFitReport(true);
      }
      if (data.fitCardUrl) {
        setFitCardUrl(data.fitCardUrl);
        setCopiedCard(false);
      }
      const nextTurns: Turn[] = (data.replies ?? []).map((r) => ({ from: "vouch", text: r }));
      if (data.referrerPreview) {
        nextTurns.push({
          from: "vouch",
          text: `— Referrer sees (private until YES) —\n${data.referrerPreview}`,
        });
      }
      setTurns((prev) => [...prev, ...nextTurns]);
    } catch {
      const fallback = simulateReply(state, tText);
      setState(fallback.state);
      setBrainStage(fallback.state.stage);
      setTurns((prev) => [
        ...prev,
        ...fallback.replies.map((r) => ({ from: "vouch" as const, text: r })),
      ]);
    } finally {
      setSending(false);
    }
  }

  function reset() {
    setShowFitReport(false);
    setLiveFitReport(undefined);
    setFitCardUrl("");
    setCopiedCard(false);
    setCvUploadError("");
    setTurns([]);
    setState({ stage: "idle" });
    setBrainStage("idle");
    setSessionId(newSessionId());
  }

  const quickButtons = brainStage === "sent" ? [...QUICK, ...REFERRER_QUICK] : QUICK;

  return (
    <>
      <nav
        aria-label="Simulator role view"
        className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 pt-6"
      >
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">
          {t("try.eyebrow")} ·{" "}
          <span className="text-muted-foreground">
            {locale === "pt-BR"
              ? "Escolha a visão"
              : locale === "es"
                ? "Elige la vista"
                : "Choose view"}
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          {WALKTHROUGH.map((item) => (
            <Link
              key={item.id}
              to="/try"
              search={item.id === "seeker" ? {} : { role: item.id }}
              aria-current={item.id === role ? "page" : undefined}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${item.id === role ? "border-primary bg-primary text-primary-foreground" : "border-primary/20 bg-card hover:bg-muted"}`}
            >
              {item.label}
            </Link>
          ))}
        </div>
      </nav>
      {role === "insider" && (
        <section className="mx-auto max-w-6xl px-5 py-12">
          <PageIntro eyebrow="For employees" title="See the text you'd get">
            Sign-up takes a minute, with your work email or LinkedIn.
          </PageIntro>
          <Link
            to="/refer"
            className="mt-6 inline-block rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground"
          >
            Become a referrer →
          </Link>
          <InsiderPreview className="mt-12" />
        </section>
      )}
      {role === "employer" && (
        <section className="mx-auto max-w-6xl px-5 py-12">
          <PageIntro eyebrow="For employers" title="See a candidate your team vouched for">
            This is what reaches your hiring team once an employee says yes.
          </PageIntro>
          <VouchedCandidate className="mt-8 max-w-xl" />
          <Link
            to="/employers"
            className="mt-6 inline-block rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground"
          >
            How it works for employers →
          </Link>
        </section>
      )}
      {role === "seeker" && (
        <>
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-14 md:grid-cols-2">
            <div>
              <PageIntro eyebrow={t("try.eyebrow")} title={t("try.title")}>
                {t("try.subtitle")}
              </PageIntro>
              <div className="mt-6">
                <SampleBadge>Simulation — sample jobs and referrers, nothing is sent</SampleBadge>
              </div>
              <div className="mt-8 flex flex-wrap gap-2">
                {quickButtons.map((q) => (
                  <button
                    key={q}
                    disabled={sending}
                    onClick={() => void send(q, REFERRER_QUICK.includes(q) ? "referrer" : "seeker")}
                    className="rounded-full border bg-card px-4 py-2 text-sm hover:bg-secondary disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-primary/30 bg-primary/5 px-4 py-2 text-sm font-medium text-primary hover:bg-primary/10 disabled:opacity-50"
                >
                  <FileUp className="h-3.5 w-3.5" aria-hidden="true" /> {t("try.attachCv")}
                </button>
              </div>
              <div className="mt-8 rounded-2xl border bg-card p-5">
                <p className="text-xs font-medium uppercase tracking-wide text-accent">
                  {t("try.cvEyebrow")}
                </p>
                <h2 className="mt-1 font-display text-lg font-semibold">{t("try.cvTitle")}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{t("try.cvBody")}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    <FileUp className="h-4 w-4" aria-hidden="true" /> {t("try.cvButton")}
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => {
                      setLiveFitReport(undefined);
                      setShowFitReport(true);
                      setTurns((prev) => [
                        ...prev,
                        { from: "seeker", text: "Sample TIPS" },
                        { from: "vouch", text: sampleFitTips() },
                      ]);
                    }}
                    className="rounded-full border bg-background px-4 py-2 text-sm font-medium hover:bg-secondary disabled:opacity-50"
                  >
                    {t("try.sampleReport")}
                  </button>
                </div>
                {cvUploadError && (
                  <p role="alert" className="mt-2 text-xs font-medium text-destructive">
                    {cvUploadError}
                  </p>
                )}
              </div>
              <div className="mt-8 rounded-2xl border bg-card p-5">
                <p className="text-xs font-medium uppercase tracking-wide text-accent">
                  More commands
                </p>
                <h2 className="mt-1 font-display text-lg font-semibold">One number, every role</h2>
                <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                  <li>
                    <strong className="text-foreground">SEEK</strong> — I'm looking for a job
                  </li>
                  <li>
                    <strong className="text-foreground">REFER</strong> — I work at a company and
                    want to help
                  </li>
                  <li>
                    <strong className="text-foreground">HIRE</strong> — my company is hiring ($49
                    pilot)
                  </li>
                  <li>
                    <strong className="text-foreground">FEEDBACK</strong> — share a note about your
                    experience
                  </li>
                </ul>
                <div className="mt-4 flex flex-wrap gap-2">
                  {(["SEEK", "REFER", "HIRE", "FEEDBACK"] as const).map((cmd) => (
                    <button
                      key={cmd}
                      disabled={sending}
                      onClick={() => void send(cmd, "seeker")}
                      className="rounded-full border bg-background px-3 py-1 text-xs font-medium hover:bg-secondary disabled:opacity-50"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Switch any time without losing your profile.
                </p>
              </div>
              <button onClick={reset} className="mt-6 text-sm text-muted-foreground underline">
                {t("try.startOver")}
              </button>
              <ScanToText
                title="Prefer real texts? Scan this"
                className="mt-8 hidden max-w-md md:flex"
              />
            </div>
            <div>
              <PhoneFrame>
                <div className="h-[460px] space-y-2 overflow-y-auto p-4" aria-live="polite">
                  {turns.length === 0 && (
                    <p className="pt-40 text-center text-sm text-muted-foreground">
                      {t("try.startPrompt")}
                    </p>
                  )}
                  {turns.map((t, i) => (
                    <Bubble key={i} turn={t} />
                  ))}
                  <div ref={endRef} />
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void send(input);
                  }}
                  className="flex gap-2 border-t p-3"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.txt"
                    onChange={(e) => void handleCvFileSelect(e)}
                    className="hidden"
                    aria-label="Upload CV PDF"
                  />
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach CV (PDF)"
                    aria-label="Attach CV (PDF)"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={t("try.inputPlaceholder")}
                    aria-label="Message"
                    className="min-w-0 flex-1 rounded-full border bg-background px-4 py-2 text-sm outline-hidden focus:ring-2 focus:ring-ring"
                  />
                  <button
                    type="submit"
                    disabled={sending}
                    aria-label="Send"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-bubble-out text-bubble-out-foreground disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </PhoneFrame>
              {showFitReport && (
                <a
                  href="#fit-report-section"
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-primary/10 px-4 py-2.5 text-sm font-semibold text-primary transition hover:bg-primary/15"
                >
                  ✨ {fitCardUrl ? t("try.jumpReportWithCard") : t("try.jumpReport")}
                </a>
              )}
            </div>
          </div>
          <section id="fit-report-section" className="mx-auto max-w-6xl scroll-mt-24 px-5 pb-20">
            {showFitReport && (
              <div className="mb-12 space-y-4">
                <FitReport {...(liveFitReport ? { liveReport: liveFitReport } : {})} />
                {fitCardUrl && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-5 py-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">
                        Share your anonymized Fit Card (zero contact details)
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        Send to an insider or Talent Sourcer so they can FLAG or YES without a cold
                        resume: {fitCardUrl}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(fitCardUrl);
                          setCopiedCard(true);
                        }}
                        className="rounded-full border bg-background px-4 py-1.5 text-xs font-semibold hover:bg-secondary"
                      >
                        {copiedCard ? "Copied link!" : "Copy card link"}
                      </button>
                      <a
                        href={fitCardUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground"
                      >
                        Open card →
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}
            <InsiderPreview />
          </section>
        </>
      )}
    </>
  );
}
