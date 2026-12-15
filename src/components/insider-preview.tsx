import { useState } from "react";
import { Bubble, PhoneFrame } from "@/components/phone-chat";
import { SampleBadge } from "@/components/sample-badge";
import { ConnectorBadge } from "@/components/connector-badge";
import { REFERRER_REPLIES, SAMPLE_REFERRER_TEXT } from "@/lib/vouch-data";

type Choice = keyof typeof REFERRER_REPLIES;

export function InsiderPreview({ className = "" }: { className?: string }) {
  const [choice, setChoice] = useState<Choice | null>(null);
  return (
    <div className={`grid items-start gap-8 md:grid-cols-[1fr_1fr] ${className}`}>
      <div>
        <h2 className="font-display text-3xl font-semibold md:text-4xl">What the insider receives</h2>
        <p className="mt-3 text-muted-foreground">
          This is the exact kind of text an employee gets. No name, number or CV — just shared background and fit. Tap a reply to see what happens on both sides.
        </p>
        <div className="mt-4"><SampleBadge>Sample message — simulation, no real person</SampleBadge></div>
        <div className="mt-3"><ConnectorBadge sample /></div>
        <div className="mt-6 flex flex-wrap gap-2">
          {(Object.keys(REFERRER_REPLIES) as Choice[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setChoice(c)}
              aria-pressed={choice === c}
              className={`rounded-full border-2 px-5 py-2 font-semibold transition-colors ${choice === c ? "border-primary bg-primary text-primary-foreground" : "border-primary/20 bg-card hover:bg-muted"}`}
            >
              Reply {c}
            </button>
          ))}
          {choice && <button type="button" onClick={() => setChoice(null)} className="px-3 text-sm text-muted-foreground underline">Reset</button>}
        </div>
        {choice && (
          <div className="mt-6 rounded-3xl bg-secondary p-5">
            <p className="text-sm font-semibold">What the job seeker gets</p>
            <div className="mt-3"><Bubble turn={{ from: "vouch", text: REFERRER_REPLIES[choice].seeker }} /></div>
          </div>
        )}
      </div>
      <PhoneFrame title="Vouch → Insider">
        <div className="space-y-2 p-4">
          <Bubble turn={{ from: "vouch", text: SAMPLE_REFERRER_TEXT }} />
          {choice && <Bubble turn={{ from: "referrer", text: choice }} />}
          {choice && <Bubble turn={{ from: "vouch", text: REFERRER_REPLIES[choice].referrer }} />}
        </div>
      </PhoneFrame>
    </div>
  );
}
