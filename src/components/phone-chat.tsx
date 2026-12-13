import type { Turn } from "@/lib/vouch-data";
import { cn } from "@/lib/utils";

export function Bubble({ turn }: { turn: Turn }) {
  const out = turn.from !== "vouch";
  return (
    <div className={cn("flex", out ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[80%] whitespace-pre-line rounded-2xl px-3.5 py-2 text-[15px] leading-snug",
          out ? "rounded-br-md bg-bubble-out text-bubble-out-foreground" : "rounded-bl-md bg-bubble-in text-foreground",
        )}
      >
        {turn.from === "referrer" && <span className="mb-0.5 block text-[11px] opacity-80">Referrer</span>}
        {turn.text}
      </div>
    </div>
  );
}

export function PhoneFrame({ children, title = "Vouch" }: { children: React.ReactNode; title?: string }) {
  return (
    <div className="mx-auto w-full max-w-sm rounded-[2.5rem] border-8 border-foreground bg-card shadow-soft">
      <div className="flex flex-col items-center border-b py-3">
        <img src="/favicon.svg" alt="" className="h-9 w-9" />
        <span className="mt-1 text-xs font-medium">{title}</span>
      </div>
      {children}
    </div>
  );
}
