import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { BadgeCheck, Lock, MessageCircle } from "lucide-react";
import { PageIntro } from "@/components/sample-badge";
import { InsiderPreview } from "@/components/insider-preview";
import { API, SITE, isWorkEmail, smsStartHref } from "@/lib/vouch-data";
import { TrustPromises } from "@/components/trust-promises";
import { Faq } from "@/components/faq";

export const Route = createFileRoute("/refer")({
  head: () => ({
    meta: [
      { title: "Become a referrer — Vouch" },
      {
        name: "description",
        content:
          "Help people from your school or past employer get referred. Verify your work email and reply YES, FLAG or NO.",
      },
      { property: "og:title", content: "Become a Vouch referrer" },
      {
        property: "og:description",
        content: "Get well-matched referral requests by text, never random cold messages.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Refer,
});

const field =
  "w-full rounded-xl border bg-background px-4 py-2.5 outline-hidden focus:ring-2 focus:ring-ring";

type PendingVerification = {
  referrerId: string;
  verificationToken?: string;
  company: string;
  companyDomain: string;
  emailSent: boolean;
  verificationCode?: string;
};

function Refer() {
  const [pending, setPending] = useState<PendingVerification | null>(null);
  const [verifiedCompany, setVerifiedCompany] = useState<{
    company: string;
    domain: string;
  } | null>(null);
  const [codeInput, setCodeInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [emailError, setEmailError] = useState("");

  async function handleRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? "");
    if (!isWorkEmail(email)) {
      setEmailError("Please use your company email, not a personal one like Gmail.");
      return;
    }
    setEmailError("");
    setFormError("");
    setSubmitting(true);

    try {
      const res = await fetch(API.referrers, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(fd.get("name") ?? ""),
          email,
          company: String(fd.get("company") ?? ""),
          role: String(fd.get("role") ?? ""),
          schools: String(fd.get("schools") ?? ""),
          pastEmployers: String(fd.get("pastEmployers") ?? ""),
          monthlyLimit: Number(fd.get("limit") ?? 2),
          phone: String(fd.get("phone") ?? ""),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        referrerId?: string;
        verificationToken?: string;
        company?: string;
        companyDomain?: string;
        emailSent?: boolean;
        verificationCode?: string;
      };
      if (!res.ok || !data.ok || !data.referrerId) {
        setFormError(data.error ?? "Could not start verification. Please check your details.");
        return;
      }
      setPending({
        referrerId: data.referrerId,
        ...(data.verificationToken ? { verificationToken: data.verificationToken } : {}),
        company: data.company ?? String(fd.get("company") ?? ""),
        companyDomain: data.companyDomain ?? "",
        emailSent: Boolean(data.emailSent),
        ...(data.verificationCode ? { verificationCode: data.verificationCode } : {}),
      });
    } catch {
      setFormError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!pending) return;
    setFormError("");
    setSubmitting(true);
    try {
      const res = await fetch(API.verifyReferrer, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          referrerId: pending.referrerId,
          code: codeInput.trim(),
          ...(pending.verificationToken ? { verificationToken: pending.verificationToken } : {}),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        company?: string;
        companyDomain?: string;
      };
      if (!res.ok || !data.ok) {
        setFormError(data.error ?? "Invalid verification code.");
        return;
      }
      setVerifiedCompany({
        company: data.company ?? pending.company,
        domain: data.companyDomain ?? pending.companyDomain,
      });
      setPending(null);
      setCodeInput("");
    } catch {
      setFormError("Network error while verifying. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-14 md:grid-cols-2">
        <div>
          <PageIntro eyebrow="For employees" title="Open a door for someone like you">
            You'll only get requests from people who share your school or past employer, with a
            short fit summary. Reply by text:
          </PageIntro>
          <dl className="mt-8 space-y-4">
            {[
              [
                "YES",
                "Agree to refer. You get their details and CV, then submit through your company's official referral portal.",
              ],
              ["FLAG", "Pass a private summary to your recruiter."],
              ["NO", "Decline politely. No hard feelings."],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-4">
                <dt className="w-16 shrink-0 font-display text-2xl font-semibold text-accent">
                  {k}
                </dt>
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
          <p className="mt-8 text-sm text-muted-foreground">
            Vouch never pays for referrals. Any referral bonus follows your employer's own policy.
          </p>
        </div>
        <div className="rounded-3xl border bg-card p-6 shadow-soft md:p-8">
          {verifiedCompany ? (
            <div className="py-8 text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                <BadgeCheck className="h-4 w-4" /> Verified at {verifiedCompany.company} (@
                {verifiedCompany.domain})
              </span>
              <p className="mt-4 font-display text-3xl">You're in! 🎉</p>
              <p className="mt-3 text-sm text-muted-foreground">
                One last step so iMessage lets Vouch text you referral requests: tap below to send
                START to {SITE.linqNumberDisplay}.
              </p>
              <a
                href={smsStartHref()}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 font-semibold text-accent-foreground shadow-soft"
              >
                <MessageCircle className="h-5 w-5" /> Activate iMessage (Text START)
              </a>
            </div>
          ) : pending ? (
            <form onSubmit={(e) => void handleVerify(e)} className="space-y-4">
              <p className="font-display text-2xl font-semibold">
                Verify your {pending.company} email
              </p>
              <p className="text-sm text-muted-foreground">
                {pending.emailSent
                  ? `We emailed a 6-digit code to your @${pending.companyDomain} inbox (check spam if you don't see it). Enter it below to go live.`
                  : `Email delivery isn't connected yet — enter the instant 6-digit code below to confirm your @${pending.companyDomain} registration:`}
              </p>
              {pending.verificationCode && (
                <div className="rounded-2xl bg-secondary p-4 text-center">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">
                    One-time verification code
                  </p>
                  <p className="mt-1 font-mono text-2xl font-semibold tracking-widest">
                    {pending.verificationCode}
                  </p>
                </div>
              )}
              <label className="block text-sm font-medium">
                6-digit verification code
                <input
                  required
                  inputMode="numeric"
                  maxLength={6}
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="123456"
                  className={`${field} mt-1 font-mono tracking-widest`}
                />
              </label>
              {formError && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {formError}
                </p>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-primary py-3 font-medium text-primary-foreground disabled:opacity-50"
              >
                {submitting ? "Verifying…" : "Confirm work email"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPending(null);
                  setFormError("");
                }}
                className="w-full text-center text-xs text-muted-foreground underline"
              >
                Use a different email
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleRegister(e)} className="space-y-4">
              <label className="block text-sm font-medium">
                Your name
                <input name="name" required className={`${field} mt-1`} />
              </label>
              <label className="block text-sm font-medium">
                Work email
                <input
                  name="email"
                  required
                  type="email"
                  placeholder="you@company.com"
                  aria-invalid={!!emailError}
                  className={`${field} mt-1`}
                />
                <span className="mt-2 block rounded-2xl bg-secondary p-3 text-xs font-normal text-muted-foreground">
                  <span className="flex items-center gap-1.5 font-medium text-foreground">
                    <Lock className="h-3.5 w-3.5" aria-hidden /> How we use your work email
                  </span>
                  <span className="mt-1 block">
                    Only to send one 6-digit code that confirms you work there. Requests come by
                    text to your phone, never to your work inbox. Candidates never see it, and we
                    never contact your employer or IT team.
                  </span>
                </span>
                {emailError && (
                  <span role="alert" className="mt-1 block text-xs font-medium text-destructive">
                    {emailError}
                  </span>
                )}
              </label>
              <label className="block text-sm font-medium">
                Company
                <input name="company" required className={`${field} mt-1`} />
              </label>
              <label className="block text-sm font-medium">
                Team or role <span className="font-normal text-muted-foreground">(optional)</span>
                <input name="role" placeholder="e.g. Product design" className={`${field} mt-1`} />
              </label>
              <label className="block text-sm font-medium">
                Alumni networks (schools)
                <input name="schools" placeholder="e.g. LUMS, ELTE" className={`${field} mt-1`} />
                <span className="mt-1 block text-xs font-normal text-muted-foreground">
                  We match you with candidates from these schools.
                </span>
              </label>
              <label className="block text-sm font-medium">
                Past employers
                <input name="pastEmployers" className={`${field} mt-1`} />
              </label>
              <label className="block text-sm font-medium">
                Requests per month
                <select name="limit" defaultValue="2" className={`${field} mt-1`}>
                  <option value="1">At most 1 a month</option>
                  <option value="2">At most 2 a month</option>
                </select>
              </label>
              <label className="block text-sm font-medium">
                Mobile number (iMessage)
                <input
                  name="phone"
                  required
                  type="tel"
                  placeholder="+1 415 555 0199"
                  className={`${field} mt-1`}
                />
              </label>
              {formError && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {formError}
                </p>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-primary py-3 font-medium text-primary-foreground disabled:opacity-50"
              >
                {submitting ? "Starting verification…" : "Verify my work email"}
              </button>
            </form>
          )}
        </div>
      </div>
      <section className="mx-auto max-w-6xl px-5 pb-16">
        <InsiderPreview />
      </section>
      <section className="mx-auto max-w-3xl px-5 pb-16">
        <h2 className="font-display text-3xl font-semibold">Questions referrers ask</h2>
        <div className="mt-6">
          <Faq groups={["referrers"]} showTitles={false} />
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 pb-20">
        <h2 className="font-display text-3xl font-semibold">
          Our promises to you and every candidate
        </h2>
        <TrustPromises className="mt-8" />
      </section>
    </>
  );
}
