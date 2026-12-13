import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { Bubble, PhoneFrame } from "@/components/phone-chat";
import { PageIntro, SampleBadge } from "@/components/sample-badge";
import { simulateReply, type SimState, type Turn } from "@/lib/vouch-data";

export const Route = createFileRoute("/try")({
  head: () => ({
    meta: [
      { title: "Try Vouch in your browser — Vouch" },
      { name: "description", content: "A web simulator of the Vouch text conversation, for anyone without an iPhone." },
      { property: "og:title", content: "Try Vouch in your browser" },
      { property: "og:description", content: "Walk through a full referral conversation without a phone." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TryPage,
});

const QUICK = ["START", "Sara, LUMS, Careem", "https://careers.acme.com/jobs/123", "ASK", "TIPS"];

function TryPage() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [state, setState] = useState<SimState>({ stage: "idle" });
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [turns]);

  function send(text: string) {
    const t = text.trim();
    if (!t) return;
    const res = simulateReply(state, t);
    setState(res.state);
    setTurns((prev) => [...prev, { from: "seeker", text: t }, ...res.replies.map((r) => ({ from: "vouch" as const, text: r }))]);
    setInput("");
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-12 px-5 py-14 md:grid-cols-2">
      <div>
        <PageIntro eyebrow="Simulator" title="Try the conversation">
          This is exactly how Vouch feels over text. Start with START, then follow along — or tap the suggestions.
        </PageIntro>
        <div className="mt-6"><SampleBadge>Simulation — sample jobs and referrers, nothing is sent</SampleBadge></div>
        <div className="mt-8 flex flex-wrap gap-2">
          {QUICK.map((q) => (
            <button key={q} onClick={() => send(q)} className="rounded-full border bg-card px-4 py-2 text-sm hover:bg-secondary">{q}</button>
          ))}
        </div>
        <button onClick={() => { setTurns([]); setState({ stage: "idle" }); }} className="mt-6 text-sm text-muted-foreground underline">Start over</button>
      </div>
      <PhoneFrame>
        <div className="h-[460px] space-y-2 overflow-y-auto p-4" aria-live="polite">
          {turns.length === 0 && <p className="pt-40 text-center text-sm text-muted-foreground">Text START to begin</p>}
          {turns.map((t, i) => <Bubble key={i} turn={t} />)}
          <div ref={endRef} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2 border-t p-3">
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Text message" aria-label="Message" className="min-w-0 flex-1 rounded-full border bg-background px-4 py-2 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
          <button type="submit" aria-label="Send" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-bubble-out text-bubble-out-foreground"><Send className="h-4 w-4" /></button>
        </form>
      </PhoneFrame>
    </div>
  );
}
