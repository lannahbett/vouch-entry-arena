import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { BadgeCheck, Linkedin, Lock, Mail, MessageCircle, ShieldCheck } from "lucide-react";
import { PageIntro } from "@/components/sample-badge";
import { InsiderPreview } from "@/components/insider-preview";
import { API, SITE, isWorkEmail, smsStartHref } from "@/lib/vouch-data";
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

type VerificationMethod = "work_email" | "linkedin";

type PendingVerification = {
  referrerId: string;
  verificationToken?: string;
  company: string;
  companyDomain: string;
  emailSent: boolean;
  verificationCode?: string;
};

function isLikelyLinkedInProfile(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return false;
    return /^\/in\/[a-zA-Z0-9%._-]{2,100}\/?$/.test(parsed.pathname);
  } catch {
    return false;
  }
}

function Refer() {
  const [roleType, setRoleType] = useState<"employee" | "talent_sourcer">("employee");
  const [method, setMethod] = useState<VerificationMethod>("work_email");
  const [pending, setPending] = useState<PendingVerification | null>(null);
  const [verifiedCompany, setVerifiedCompany] = useState<{
    company: string;
    domain: string;
    method: VerificationMethod;
    pendingReview?: boolean;
  } | null>(null);
  const [codeInput, setCodeInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [linkedinError, setLinkedinError] = useState("");
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const linkedinInputRef = useRef<HTMLInputElement | null>(null);

  async function handleRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? "").trim();
    const linkedinUrl = String(fd.get("linkedinUrl") ?? "").trim();

    if (method === "work_email") {
      if (!isWorkEmail(email)) {
        setEmailError(
          "Please use your company email, not a personal one like Gmail — or switch to LinkedIn above.",
        );
        emailInputRef.current?.focus();
        emailInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      setEmailError("");
    } else {
      if (!isLikelyLinkedInProfile(linkedinUrl)) {
        setLinkedinError(
          "Please enter a valid LinkedIn profile URL (e.g. https://linkedin.com/in/your-name).",
        );
        linkedinInputRef.current?.focus();
        linkedinInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      setLinkedinError("");
    }

    setFormError("");
    setSubmitting(true);

    try {
      const payload: Record<string, unknown> = {
        roleType,
        verificationMethod: method,
        name: String(fd.get("name") ?? ""),
        company: String(fd.get("company") ?? ""),
        role: String(fd.get("role") ?? ""),
        schools: String(fd.get("schools") ?? ""),
        pastEmployers: String(fd.get("pastEmployers") ?? ""),
        monthlyLimit: Number(fd.get("limit") ?? 2),
        phone: String(fd.get("phone") ?? ""),
      };
      if (method === "work_email") {
        payload["email"] = email;
      } else {
        payload["linkedinUrl"] = linkedinUrl;
      }

      const res = await fetch(API.referrers, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        verified?: boolean;
        verificationMethod?: VerificationMethod;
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

      if (data.verificationMethod === "linkedin") {
        setVerifiedCompany({
          company: data.company ?? String(fd.get("company") ?? ""),
          domain: data.companyDomain ?? "",
          method: "linkedin",
          pendingReview: !data.verified,
        });
        setPending(null);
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
        method: "work_email",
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
          <PageIntro eyebrow="For employees" title="Keep 100% of your company's referral bonus">
            Most enterprises pay $1,000–$5,000+ when someone you refer gets hired. Vouch texts you
            pre-screened candidates from your school or past employer — reply in 30 seconds:
          </PageIntro>
          <dl className="mt-8 space-y-4">
            {[
              [
                "YES",
                "Refer via your company's official internal portal (Workday, SuccessFactors, Taleo) and keep 100% of your employer's bonus.",
              ],
              [
                "FLAG",
                "Don't know them personally? Pass an anonymized fit card to your Talent Sourcing team — zero personal endorsement required.",
              ],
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
          <p className="mt-8 text-sm text-muted-foreground">
            100% HR-compliant · max 2 vetted texts/month · text STOP or DELETE anytime. Work email
            is deleted immediately after verification (or verify with LinkedIn).
          </p>
        </div>
        <div className="rounded-3xl border bg-card p-6 shadow-soft md:p-8">
          {verifiedCompany ? (
            <div className="py-8 text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                <BadgeCheck className="h-4 w-4" />{" "}
                {verifiedCompany.pendingReview
                  ? `Pending review · ${verifiedCompany.company}`
                  : verifiedCompany.method === "linkedin"
                    ? `LinkedIn-verified at ${verifiedCompany.company}`
                    : `Domain-verified at ${verifiedCompany.company} (@${verifiedCompany.domain})`}
              </span>
              <p className="mt-4 font-display text-3xl">
                {verifiedCompany.pendingReview ? "Profile received!" : "You're in! 🎉"}
              </p>
              {verifiedCompany.pendingReview && (
                <p className="mt-2 text-sm text-muted-foreground">
                  To protect candidate privacy, LinkedIn sign-ups go through a quick manual check
                  before appearing on /companies or receiving referral requests. Want instant
                  verification? Use your work email (deleted right after 1 code).
                </p>
              )}
              {verifiedCompany.method === "work_email" && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Your work email has been permanently deleted — only your company domain is kept.
                </p>
              )}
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
                  : `We couldn't reach your @${pending.companyDomain} inbox right now (some corporate IT filters block external senders). Try again or switch to LinkedIn sign-up.`}
              </p>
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
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Compliance check — your role
                </p>
                <div
                  role="tablist"
                  aria-label="Your role"
                  className="mt-2 grid grid-cols-2 gap-2 rounded-2xl bg-secondary p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={roleType === "employee"}
                    onClick={() => setRoleType("employee")}
                    className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
                      roleType === "employee"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Employee (Insider)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={roleType === "talent_sourcer"}
                    onClick={() => setRoleType("talent_sourcer")}
                    className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
                      roleType === "talent_sourcer"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Talent Sourcer / HR
                  </button>
                </div>
              </div>

              {roleType === "talent_sourcer" ? (
                <div className="space-y-4 rounded-2xl border bg-secondary/60 p-5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                    <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    100% Enterprise Referral Policy Compliance
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Because internal HR, recruiters, and hiring managers are usually excluded from
                    employee referral bonuses, Vouch gives in-house Talent Sourcers &amp; TA teams a
                    dedicated, compliant pipeline of AI-vetted and employee-FLAGged candidates
                    instead.
                  </p>
                  <Link
                    to="/employers"
                    className="inline-flex w-full items-center justify-center rounded-full bg-primary py-3 text-sm font-semibold text-primary-foreground"
                  >
                    Go to Talent Sourcing Pilot →
                  </Link>
                </div>
              ) : (
                <form onSubmit={(e) => void handleRegister(e)} className="space-y-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Choose how to verify
                    </p>
                    <div
                      role="tablist"
                      aria-label="Verification method"
                      className="mt-2 grid grid-cols-2 gap-2 rounded-2xl bg-secondary p-1"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={method === "work_email"}
                        onClick={() => {
                          setMethod("work_email");
                          setLinkedinError("");
                          setFormError("");
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                          method === "work_email"
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Mail className="h-3.5 w-3.5" aria-hidden /> Work email
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={method === "linkedin"}
                        onClick={() => {
                          setMethod("linkedin");
                          setEmailError("");
                          setFormError("");
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                          method === "linkedin"
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Linkedin className="h-3.5 w-3.5" aria-hidden /> LinkedIn (no work email)
                      </button>
                    </div>
                  </div>

                  <label className="block text-sm font-medium">
                    Your name
                    <input name="name" required className={`${field} mt-1`} />
                  </label>

                  {method === "work_email" ? (
                    <label className="block text-sm font-medium">
                      Work email
                      <input
                        ref={emailInputRef}
                        name="email"
                        required
                        type="email"
                        placeholder="you@company.com"
                        aria-invalid={!!emailError}
                        className={`${field} mt-1`}
                      />
                      <span className="mt-2 block rounded-2xl bg-secondary p-3 text-xs font-normal text-muted-foreground">
                        <span className="flex items-center gap-1.5 font-medium text-foreground">
                          <Lock className="h-3.5 w-3.5" aria-hidden /> Zero-retention work email
                          check
                        </span>
                        <span className="mt-1 block">
                          Used once to send a 6-digit code, then permanently deleted — we never
                          store your work email or email your work inbox again. All requests go to
                          your personal phone, candidates stay anonymous until you say YES, and you
                          can text DELETE anytime. Prefer not to use work email? Switch to LinkedIn
                          above.
                        </span>
                      </span>
                      {emailError && (
                        <span
                          role="alert"
                          className="mt-1 block text-xs font-medium text-destructive"
                        >
                          {emailError}
                        </span>
                      )}
                    </label>
                  ) : (
                    <label className="block text-sm font-medium">
                      LinkedIn profile URL
                      <input
                        ref={linkedinInputRef}
                        name="linkedinUrl"
                        required
                        type="url"
                        placeholder="https://linkedin.com/in/your-name"
                        aria-invalid={!!linkedinError}
                        className={`${field} mt-1`}
                      />
                      <span className="mt-2 block rounded-2xl bg-secondary p-3 text-xs font-normal text-muted-foreground">
                        <span className="flex items-center gap-1.5 font-medium text-foreground">
                          <Lock className="h-3.5 w-3.5" aria-hidden /> No work email required
                        </span>
                        <span className="mt-1 block">
                          Great if your company IT blocks external emails or you prefer keeping your
                          work inbox separate. Candidates never see your profile or contact details
                          until you reply YES, and you can text DELETE anytime.
                        </span>
                      </span>
                      {linkedinError && (
                        <span
                          role="alert"
                          className="mt-1 block text-xs font-medium text-destructive"
                        >
                          {linkedinError}
                        </span>
                      )}
                    </label>
                  )}
                  <label className="block text-sm font-medium">
                    Company
                    <input name="company" required className={`${field} mt-1`} />
                  </label>
                  <label className="block text-sm font-medium">
                    Team or role{" "}
                    <span className="font-normal text-muted-foreground">(optional)</span>
                    <input
                      name="role"
                      placeholder="e.g. Product design"
                      className={`${field} mt-1`}
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    Alumni networks (schools)
                    <input
                      name="schools"
                      placeholder="e.g. LUMS, ELTE"
                      className={`${field} mt-1`}
                    />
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
                    Personal mobile (iMessage or SMS — never your work phone)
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
                    {submitting
                      ? "Starting verification…"
                      : method === "linkedin"
                        ? "Join with LinkedIn"
                        : "Verify my work email"}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
      <section className="mx-auto max-w-6xl px-5 pb-16">
        <InsiderPreview />
      </section>
      <section className="mx-auto max-w-3xl px-5 pb-20">
        <h2 className="font-display text-3xl font-semibold">Questions referrers ask</h2>
        <div className="mt-6">
          <Faq groups={["referrers"]} showTitles={false} />
        </div>
      </section>
    </>
  );
}
