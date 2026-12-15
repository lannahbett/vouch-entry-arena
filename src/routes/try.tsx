import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { Bubble, PhoneFrame } from "@/components/phone-chat";
import { InsiderPreview } from "@/components/insider-preview";
import { ScanToText } from "@/components/scan-to-text";
import { FitReport } from "@/components/fit-report";
import { PageIntro, SampleBadge } from "@/components/sample-badge";
import { VouchedCandidate } from "@/components/vouched-candidate";
import { API, WALKTHROUGH, sampleFitTips, simulateReply, type SimState, type Turn } from "@/lib/vouch-data";

export const Route = createFileRoute("/try")({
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
  sessionId?: string;
  stage?: string;
  replies?: string[];
  referrerPreview?: string;
};

function TryPage() {
  const role = Route.useSearch().role ?? "seeker";
  const [turns, setTurns] = useState<Turn[]>([]);
  const [state, setState] = useState<SimState>({ stage: "idle" });
  const [brainStage, setBrainStage] = useState<string>("idle");
  const [sessionId, setSessionId] = useState<string>(() => newSessionId());
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [showFitReport, setShowFitReport] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [turns]);

  async function send(text: string, role: "seeker" | "referrer" = "seeker") {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    setInput("");

    const outgoingRole: Turn["from"] =
      role === "referrer" || (brainStage === "sent" && /^(YES|FLAG|NO)$/i.test(t))
        ? "referrer"
        : "seeker";

    setTurns((prev) => [...prev, { from: outgoingRole, text: t }]);

    try {
      const res = await fetch(API.brain, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, message: t, role: outgoingRole, channel: "web" }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as BrainApiResult;
      if (data.sessionId) setSessionId(data.sessionId);
      if (data.stage) setBrainStage(data.stage);
      const nextTurns: Turn[] = (data.replies ?? []).map((r) => ({ from: "vouch", text: r }));
      if (data.referrerPreview) {
        nextTurns.push({
          from: "vouch",
          text: `— Referrer sees (private until YES) —\n${data.referrerPreview}`,
        });
      }
      setTurns((prev) => [...prev, ...nextTurns]);
    } catch {
      const fallback = simulateReply(state, t);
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
    setTurns([]);
    setState({ stage: "idle" });
    setBrainStage("idle");
    setSessionId(newSessionId());
  }

  const quickButtons = brainStage === "sent" ? [...QUICK, ...REFERRER_QUICK] : QUICK;

  return (
    <>
      <nav aria-label="Choose who you are" className="mx-auto max-w-6xl px-5 pt-8">
        <p className="text-sm font-medium text-muted-foreground">Which one are you?</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {WALKTHROUGH.map((t) => (
            <Link
              key={t.id}
              to="/try"
              search={t.id === "seeker" ? {} : { role: t.id }}
              aria-current={t.id === role ? "page" : undefined}
              className={`rounded-full border-2 px-4 py-2.5 text-center text-sm font-semibold transition-colors ${t.id === role ? "border-primary bg-primary text-primary-foreground" : "border-primary/20 bg-card hover:bg-muted"}`}
            >
              {t.label}
            </Link>
          ))}
        </div>
      </nav>
      {role === "insider" && (
        <section className="mx-auto max-w-6xl px-5 py-12">
          <PageIntro eyebrow="For employees" title="See the text you'd get">
            Sign-up takes a minute, with your work email or LinkedIn.
          </PageIntro>
          <Link to="/refer" className="mt-6 inline-block rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground">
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
          <Link to="/employers" className="mt-6 inline-block rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground">
            How it works for employers →
          </Link>
        </section>
      )}
      {role === "seeker" && (
      <>
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-14 md:grid-cols-2">
        <div>
          <PageIntro eyebrow="Simulator" title="Try the conversation">
            This is exactly how Vouch feels over text. Start with START, then follow along — or tap
            the suggestions.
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
          </div>
          <div className="mt-8 rounded-2xl border bg-card p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-accent">Smarter Fit · sample preview</p>
            <h2 className="mt-1 font-display text-lg font-semibold">See what better preparation looks like</h2>
            <p className="mt-2 text-sm text-muted-foreground">3 strengths, 2 improvement areas and 1 CV suggestion. This prewritten example uses Sara and an Acme role, not your personal details.</p>
            <button
              type="button"
              disabled={sending}
              onClick={() => {
                setShowFitReport(true);
                setTurns((prev) => [...prev, { from: "seeker", text: "Sample TIPS" }, { from: "vouch", text: sampleFitTips() }]);
              }}
              className="mt-4 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >Try sample TIPS</button>
            <p className="mt-3 text-xs text-muted-foreground">No live command is sent and your conversation progress stays unchanged.</p>
          </div>
          <div className="mt-8 rounded-2xl border bg-card p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-accent">More commands</p>
            <h2 className="mt-1 font-display text-lg font-semibold">One number, every role</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>
                <strong className="text-foreground">SEEK</strong> — I'm looking for a job
              </li>
              <li>
                <strong className="text-foreground">REFER</strong> — I work at a company and want to
                help
              </li>
              <li>
                <strong className="text-foreground">HIRE</strong> — my company is hiring ($49 pilot)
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
            Start over
          </button>
          <ScanToText
            title="Prefer real texts? Scan this"
            className="mt-8 hidden max-w-md md:flex"
          />
        </div>
        <PhoneFrame>
          <div className="h-[460px] space-y-2 overflow-y-auto p-4" aria-live="polite">
            {turns.length === 0 && (
              <p className="pt-40 text-center text-sm text-muted-foreground">Text START to begin</p>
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
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Text message"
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
      </div>
      <section className="mx-auto max-w-6xl px-5 pb-20">
        {showFitReport && <div className="mb-12"><FitReport /></div>}
        <InsiderPreview />
      </section>
      </>
      )}
    </>
  );
}
