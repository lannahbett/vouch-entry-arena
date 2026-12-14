import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PageIntro, SampleBadge } from "@/components/sample-badge";
import { InsiderPreview } from "@/components/insider-preview";
import { isWorkEmail } from "@/lib/vouch-data";
import { TrustPromises } from "@/components/trust-promises";

export const Route = createFileRoute("/refer")({
  head: () => ({
    meta: [
      { title: "Become a referrer — Vouch" },
      { name: "description", content: "Help people from your school or past employer get referred. Verify your work email and reply YES, FLAG or NO." },
      { property: "og:title", content: "Become a Vouch referrer" },
      { property: "og:description", content: "Get well-matched referral requests by text, never random cold messages." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Refer,
});

const field = "w-full rounded-xl border bg-background px-4 py-2.5 outline-hidden focus:ring-2 focus:ring-ring";

function Refer() {
  const [done, setDone] = useState(false);
  const [emailError, setEmailError] = useState("");
  return (
    <>
    <div className="mx-auto grid max-w-6xl gap-12 px-5 py-14 md:grid-cols-2">
      <div>
        <PageIntro eyebrow="For employees" title="Open a door for someone like you">
          You'll only get requests from people who share your school or past employer, with a short fit summary. Reply by text:
        </PageIntro>
        <dl className="mt-8 space-y-4">
          {[["YES", "Agree to refer. You get their details and CV, then submit through your company's official referral portal."],
            ["FLAG", "Pass a private summary to your recruiter."],
            ["NO", "Decline politely. No hard feelings."]].map(([k, v]) => (
            <div key={k} className="flex gap-4">
              <dt className="w-16 shrink-0 font-display text-2xl font-semibold text-accent">{k}</dt>
              <dd className="text-muted-foreground">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-8 rounded-3xl bg-secondary p-5">
          <p className="font-semibold">What it's like</p>
          <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
            <li>• At most 2 requests a month</li>
            <li>• Review each candidate by text, one-tap YES / FLAG / NO</li>
            <li>• No spam, no cold messages, stop any time by texting STOP</li>
          </ul>
        </div>
        <p className="mt-8 text-sm text-muted-foreground">Vouch never pays for referrals. Any referral bonus follows your employer's own policy.</p>
      </div>
      <div className="rounded-3xl border bg-card p-6 shadow-soft md:p-8">
        {done ? (
          <div className="py-10 text-center">
            <p className="font-display text-3xl">Thanks! 🎉</p>
            <p className="mt-3 text-muted-foreground">Sign-up isn't saved yet — this is a preview. Work-email verification opens in v0.3.</p>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const email = String(new FormData(e.currentTarget).get("email") ?? "");
              if (!isWorkEmail(email)) { setEmailError("Please use your company email, not a personal one like Gmail."); return; }
              setEmailError("");
              setDone(true);
            }}
            className="space-y-4"
          >
            <SampleBadge>Preview — sign-up opens in v0.3</SampleBadge>
            <label className="block text-sm font-medium">Your name<input required className={`${field} mt-1`} /></label>
            <label className="block text-sm font-medium">Work email<input name="email" required type="email" placeholder="you@company.com" aria-invalid={!!emailError} className={`${field} mt-1`} /><span className="mt-1 block text-xs font-normal text-muted-foreground">We only use your company domain to verify you work there.</span>{emailError && <span role="alert" className="mt-1 block text-xs font-medium text-destructive">{emailError}</span>}</label>
            <label className="block text-sm font-medium">Company<input required className={`${field} mt-1`} /></label>
            <label className="block text-sm font-medium">Team or role <span className="font-normal text-muted-foreground">(optional)</span><input placeholder="e.g. Product design" className={`${field} mt-1`} /></label>
            <label className="block text-sm font-medium">Alumni networks (schools)<input placeholder="e.g. LUMS, ELTE" className={`${field} mt-1`} /><span className="mt-1 block text-xs font-normal text-muted-foreground">We match you with candidates from these schools.</span></label>
            <label className="block text-sm font-medium">Past employers<input className={`${field} mt-1`} /></label>
            <label className="block text-sm font-medium">Requests per month
              <select name="limit" defaultValue="2" className={`${field} mt-1`}>
                <option value="1">At most 1 a month</option>
                <option value="2">At most 2 a month</option>
              </select>
            </label>
            <label className="block text-sm font-medium">Mobile number (iMessage)<input required type="tel" className={`${field} mt-1`} /></label>
            <button type="submit" className="w-full rounded-full bg-primary py-3 font-medium text-primary-foreground">Verify my work email</button>
          </form>
        )}
      </div>
    </div>
    <section className="mx-auto max-w-6xl px-5 pb-16"><InsiderPreview /></section>
    <section className="mx-auto max-w-6xl px-5 pb-20">
      <h2 className="font-display text-3xl font-semibold">Our promises to you and every candidate</h2>
      <TrustPromises className="mt-8" />
    </section>
    </>
  );
}
