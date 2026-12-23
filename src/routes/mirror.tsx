import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bubble, PhoneFrame } from "@/components/phone-chat";
import { LiveActivityStrip } from "@/components/live-activity-strip";
import { PageIntro, SampleBadge } from "@/components/sample-badge";
import { API, SAMPLE_TURNS, type Turn } from "@/lib/vouch-data";

export const Route = createFileRoute("/mirror")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Live conversation mirror — Vouch" },
      {
        name: "description",
        content: "The five latest Vouch conversation turns, with names and numbers redacted.",
      },
      { property: "og:title", content: "Live conversation mirror — Vouch" },
      {
        property: "og:description",
        content: "Watch real Vouch conversations, redacted for privacy.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Mirror,
});

async function fetchTurns(): Promise<{ turns: Turn[]; live: boolean }> {
  try {
    const res = await fetch(API.turns);
    if (!res.ok) throw new Error();
    const body: unknown = await res.json();
    const obj = Array.isArray(body) ? null : (body as { turns?: unknown; source?: unknown });
    const list = Array.isArray(body) ? body : obj?.turns;
    if (!Array.isArray(list) || list.length === 0) throw new Error();
    const isLive = obj?.source !== "sample";
    return { turns: (list as Turn[]).slice(-5), live: isLive };
  } catch {
    return { turns: SAMPLE_TURNS, live: false };
  }
}

function Mirror() {
  const { data } = useQuery({ queryKey: ["turns"], queryFn: fetchTurns, refetchInterval: 10000 });
  return (
    <div className="mx-auto grid max-w-6xl gap-12 px-5 py-14 md:grid-cols-2">
      <div>
        <PageIntro eyebrow="Live mirror" title="Real conversations, privately shown">
          The five latest messages sent through Vouch. Names, numbers and links are redacted.
          Refreshes every 10 seconds.
        </PageIntro>
        <div className="mt-6">
          {data?.live ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" /> Live
            </span>
          ) : (
            <SampleBadge>Sample turns — live data appears once texting is on</SampleBadge>
          )}
        </div>
      </div>
      <PhoneFrame title="Vouch · redacted">
        <div className="space-y-2 p-4">
          {(data?.turns ?? SAMPLE_TURNS).map((t, i) => (
            <Bubble key={i} turn={t} />
          ))}
        </div>
      </PhoneFrame>
      <div className="md:col-span-2">
        <LiveActivityStrip />
      </div>
    </div>
  );
}
